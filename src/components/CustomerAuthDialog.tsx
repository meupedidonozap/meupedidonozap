import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { refreshAccessAfterSignIn } from "@/lib/sessionCleanup";
import { getVerifiedUser } from '@/lib/authSession';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useCustomerProfile, useUpsertCustomerProfile } from "@/hooks/useCustomerProfile";
import { fetchAddressByCep } from "@/lib/cepLookup";
import { formatPhone, formatCEP } from "@/lib/formatters";
import { buildCustomerEmail, buildCustomerPassword, buildStoreScopedEmail } from "@/lib/customerAuth";
import { LEGACY_ACCESS_MESSAGE, fetchLegacyCustomerAccount, shouldDisconnectLegacyAccount } from "@/lib/legacyCustomerAccount";
import { getCustomerError } from '@/lib/customerValidation';
import { isManagedCustomerStore } from '@/lib/customerDataAccess';
import { buildAttendanceLink } from '@/lib/supportContact';

const brazilianStates = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

interface CustomerAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storeId: string;
  storeSlug?: string;
  /** Exibe a aba "Cadastrar" (configuração da loja). Padrão: sim. */
  allowSignup?: boolean;
  /** Cadastro completo obrigatório e sujeito a aprovação (loja exige login). */
  requireApproval?: boolean;
  supportWhatsapp?: string;
  /** Abre direto no formulário de dados (usuário já logado sem cadastro). */
  startAtProfile?: boolean;
  /** Aviso mostrado acima das abas de entrada. */
  accessNotice?: string;
}

type Step = "auth" | "profile" | "forgot";

export function ApprovalNotice({
  kind,
  supportWhatsapp,
}: {
  kind: "success" | "duplicate" | "pending";
  supportWhatsapp?: string;
}) {
  const digits = (supportWhatsapp || "").replace(/\D/g, "");
  const full = digits ? (digits.startsWith("55") ? digits : `55${digits}`) : "";
  const local = full.slice(2);
  const pretty = local.length >= 10 ? `(${local.slice(0, 2)}) ${local.slice(2)}` : digits;
  const title =
    kind === "success"
      ? "CADASTRO REALIZADO COM SUCESSO"
      : kind === "duplicate"
        ? "CADASTRO JÁ REALIZADO"
        : "CADASTRO EM ANÁLISE";
  return (
    <div className="space-y-3 py-2 text-center">
      <p className="text-lg font-bold text-primary">{title}</p>
      <p className="font-medium">Aguarde a aprovação.</p>
      {full && (
        <p className="text-sm text-muted-foreground">
          Dúvidas? Acesse o contato no WhatsApp{" "}
          <a
            className="font-semibold text-primary underline"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://wa.me/${full}?text=${encodeURIComponent("Olá! Fiz meu cadastro na loja e aguardo aprovação.")}`}
          >
            {pretty}
          </a>
        </p>
      )}
    </div>
  );
}

export default function CustomerAuthDialog({
  open,
  onOpenChange,
  storeId,
  storeSlug,
  allowSignup: requestedSignup = true,
  requireApproval = false,
  startAtProfile = false,
  supportWhatsapp,
  accessNotice,
}: CustomerAuthDialogProps) {
  const managedCustomer = isManagedCustomerStore(storeSlug);
  const allowSignup = requestedSignup && !managedCustomer;
  const attendanceUrl = buildAttendanceLink(storeSlug);
  const [notice, setNotice] = useState<"success" | "duplicate" | null>(null);
  useEffect(() => {
    if (!open) setNotice(null);
  }, [open]);
  const { signIn, signUp, user } = useAuth();
  const queryClient = useQueryClient();
  const upsertProfile = useUpsertCustomerProfile();
  const { data: savedProfile } = useCustomerProfile(user?.id, storeId);
  const showCodeTab = storeSlug === "dicolore" || storeSlug === "dicoloresenses";
  const [loading, setLoading] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [step, setStep] = useState<Step>("auth");
  const [authTab, setAuthTab] = useState<"code" | "login" | "register">(showCodeTab ? "code" : "login");
  const [loginData, setLoginData] = useState({ email: "", password: "" });
  const [codeLoginData, setCodeLoginData] = useState({ codigo: "", password: "" });
  const [showCodePwd, setShowCodePwd] = useState(false);
  const [registerData, setRegisterData] = useState({ email: "", password: "" });
  const [forgotEmail, setForgotEmail] = useState("");
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [profileData, setProfileData] = useState({
    name: "",
    cpfCnpj: "",
    ie: "",
    whatsapp: "",
    cep: "",
    uf: "",
    city: "",
    neighborhood: "",
    address: "",
    number: "",
    complement: "",
  });

  useEffect(() => {
    if (open && startAtProfile && savedProfile && !managedCustomer) {
      setProfileData({ name: savedProfile.name, cpfCnpj: savedProfile.cpfCnpj, ie: savedProfile.ie || '', whatsapp: savedProfile.whatsapp, cep: savedProfile.cep, uf: savedProfile.uf, city: savedProfile.city, neighborhood: savedProfile.neighborhood, address: savedProfile.address, number: savedProfile.number, complement: savedProfile.complement || '' });
    }
  }, [open, startAtProfile, savedProfile, managedCustomer]);

  // Reset step when dialog closes
  useEffect(() => {
    if (!open) {
      setStep("auth");
    } else if (startAtProfile) {
      setStep("profile");
    }
  }, [open, startAtProfile]);

  const currentSlug = () => storeSlug || window.location.pathname.split("/").filter(Boolean)[0] || "";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginData.email || !loginData.password) {
      toast.error("Preencha todos os campos");
      return;
    }
    setLoading(true);
    const scopedLogin = buildStoreScopedEmail(loginData.email, currentSlug());
    let { error } = await signIn(scopedLogin, loginData.password);
    if (error) ({ error } = await signIn(loginData.email, loginData.password));
    setLoading(false);
    if (error) {
      toast.error(error.message === "Invalid login credentials" ? "Email ou senha incorretos" : error.message);
    } else {
      // Permissões são sempre relidas com a conta que acabou de entrar, nunca de uma resposta anterior.
      refreshAccessAfterSignIn(queryClient);
      // DiColore: a entrada por e-mail é só da equipe; conta antiga de cliente não entra mais.
      if (currentSlug() === "dicolore" && shouldDisconnectLegacyAccount({ slug: "dicolore", isStaff: false, serverAnswer: await fetchLegacyCustomerAccount() })) {
        await supabase.auth.signOut();
        toast.error("Esta entrada é só para representantes e administradores. " + LEGACY_ACCESS_MESSAGE, { duration: 10000 });
        setLoginData({ email: "", password: "" });
        setAuthTab("code");
        return;
      }
      const { data: authData } = await getVerifiedUser();
      const uid = authData.user?.id;
      const { data: prof } = uid
        ? await supabase.from("customer_profiles").select("id").eq("user_id", uid).eq("store_id", storeId).maybeSingle()
        : { data: null };
      if (!prof && allowSignup) {
        toast.info("Você ainda não tem cadastro nesta loja. Preencha seus dados.");
        setStep("profile");
        return;
      }
      toast.success("Login realizado!");
      onOpenChange(false);
    }
  };

  const handleCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const codigo = codeLoginData.codigo.trim();
    const password = codeLoginData.password.trim();
    if (!codigo || !password) {
      toast.error("Preencha código e senha");
      return;
    }
    const slug = storeSlug || window.location.pathname.split("/").filter(Boolean)[0] || "loja";
    const email = buildCustomerEmail(codigo, slug);
    setLoading(true);
    let { error } = await signIn(email, password);
    // Senhas curtas (ex.: código de 5 dígitos) são completadas internamente.
    if (error) {
      const fallback = buildCustomerPassword(password);
      if (fallback !== password) {
        const retry = await signIn(email, fallback);
        error = retry.error;
      }
    }
    setLoading(false);
    if (error) {
      toast.error("Código ou senha incorretos. Confira com o seu representante.");
    } else {
      refreshAccessAfterSignIn(queryClient);
      toast.success("Login realizado!");
      onOpenChange(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerData.email || !registerData.password) {
      toast.error("Preencha todos os campos");
      return;
    }
    if (registerData.password.length < 8 || !/[A-Za-z]/.test(registerData.password) || !/\d/.test(registerData.password)) {
      toast.error("A senha precisa ter no mínimo 8 caracteres, com letras e números. Ex: Maria@2026");
      return;
    }
    setLoading(true);
    // Conta própria desta loja: o mesmo e-mail pode ter cadastro em outras lojas.
    const scopedEmail = buildStoreScopedEmail(registerData.email, currentSlug());
    const { hasSession, error } = await signUp(scopedEmail, registerData.password);
    setLoading(false);
    if (error) {
      const msg = (error.message || "").toLowerCase();
      if (
        msg.includes("already registered") ||
        msg.includes("user already exists") ||
        (error as any).code === "user_already_exists"
      ) {
        // A conta de acesso é única na plataforma, mas o cadastro de cliente é por loja.
        // Se a senha confere, abre o cadastro desta loja quando ainda não existir.
        setLoading(true);
        const { error: loginErr } = await signIn(scopedEmail, registerData.password);
        if (!loginErr) {
          const { data: authData } = await getVerifiedUser();
          const uid = authData.user?.id;
          const { data: prof } = uid
            ? await supabase
                .from("customer_profiles")
                .select("id")
                .eq("user_id", uid)
                .eq("store_id", storeId)
                .maybeSingle()
            : { data: null };
          setLoading(false);
          if (!prof) {
            toast.success("Conta encontrada! Preencha seus dados para esta loja.");
            setStep("profile");
            return;
          }
          if (requireApproval && !savedProfile) {
            setNotice("duplicate");
            return;
          }
          toast.success("Login realizado!");
          onOpenChange(false);
          return;
        }
        setLoading(false);
        toast.info(
          "Este e-mail já está cadastrado nesta loja. Entre com sua senha ou use \"Esqueci a senha\".",
          { duration: 8000 },
        );
        setLoginData({ email: registerData.email, password: "" });
        setAuthTab("login");
      } else if (msg.includes("password")) {
        toast.error("Senha muito fácil ou comum. Crie outra com 8+ caracteres, letras maiúsculas, minúsculas, números e um símbolo. Ex: Maria@2026", { duration: 9000 });
      } else {
        toast.error(error.message);
      }
    } else if (hasSession) {
      toast.success("Conta criada! Preencha seus dados.");
      setStep("profile");
    } else {
      toast.error("Não foi possível criar a conta. Tente novamente.");
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) {
      toast.error("Informe o email");
      return;
    }
    setLoading(true);
    const slug = storeSlug || window.location.pathname.split("/").filter(Boolean)[0] || "";
    const redirectTo = slug
      ? `${window.location.origin}/${slug}/redefinir-senha`
      : `${window.location.origin}/redefinir-senha`;
    const { error } = await supabase.auth.resetPasswordForEmail(buildStoreScopedEmail(forgotEmail, slug), {
      redirectTo,
    });
    await supabase.auth.resetPasswordForEmail(forgotEmail, { redirectTo });
    setLoading(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Link enviado! Verifique seu email.");
      setForgotEmail("");
      setStep("auth");
    }
  };

  const handleCepChange = async (value: string) => {
    const formatted = formatCEP(value);
    setProfileData((prev) => ({ ...prev, cep: formatted }));
    const cleaned = formatted.replace(/\D/g, "");
    if (cleaned.length === 8) {
      setCepLoading(true);
      const result = await fetchAddressByCep(cleaned);
      setCepLoading(false);
      if (result) {
        setProfileData((prev) => ({
          ...prev,
          uf: result.uf,
          city: result.city,
          neighborhood: result.neighborhood,
          address: result.address,
        }));
      } else {
        toast.error("CEP não encontrado");
      }
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (managedCustomer) {
      toast.error('O cadastro é mantido pela loja. Entre em contato com seu representante.');
      return;
    }
    const customerError = getCustomerError(profileData);
    if (customerError) {
      toast.error(customerError);
      return;
    }
    if (!user?.id) {
      toast.error("Sessão não encontrada. Feche esta janela, faça login e tente novamente.");
      return;
    }
    setLoading(true);
    try {
      if (requireApproval && !savedProfile) {
        const doc = profileData.cpfCnpj.replace(/\D/g, "");
        const { data: existing } = await supabase.rpc("find_customer_by_document", { p_store_id: storeId, p_doc: doc });
        if (Array.isArray(existing) && existing.length > 0) {
          setNotice("duplicate");
          return;
        }
      }
      await upsertProfile.mutateAsync({
        userId: user.id,
        storeId,
        name: profileData.name,
        cpfCnpj: profileData.cpfCnpj.replace(/\D/g, ""),
        whatsapp: profileData.whatsapp,
        cep: profileData.cep,
        uf: profileData.uf,
        city: profileData.city,
        neighborhood: profileData.neighborhood,
        address: profileData.address,
        number: profileData.number,
        complement: profileData.complement || undefined,
      });
      if (profileData.ie.trim() && user?.id) {
        await supabase
          .from("customer_profiles")
          .update({ ie: profileData.ie.trim() })
          .eq("user_id", user.id)
          .eq("store_id", storeId).select().single();
      }
      if (requireApproval && !savedProfile) {
        setNotice("success");
        return;
      }
      toast.success("Cadastro completo!", { duration: 8000 });
      onOpenChange(false);
    } catch (err: any) {
      const msg = err.message?.includes("row-level security")
        ? "Sua sessão expirou. Feche esta janela, faça login novamente e tente salvar."
        : err.message || "Erro ao salvar perfil";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (notice) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <ApprovalNotice kind={notice} supportWhatsapp={supportWhatsapp} />
          <Button className="w-full" onClick={() => onOpenChange(false)}>
            OK
          </Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {step === "auth" && (allowSignup ? "Entrar ou Cadastrar" : "Confirmar")}
            {step === "profile" && "Complete seu Cadastro"}
            {step === "forgot" && "Redefinir Senha"}
          </DialogTitle>
        </DialogHeader>

        {step === "auth" && (
          <>
          {accessNotice && (
            <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm font-medium text-foreground">{accessNotice}</p>
          )}
          <Tabs value={authTab} onValueChange={(v) => setAuthTab(v as "code" | "login" | "register")}>
            <TabsList
              className={`grid w-full ${(showCodeTab ? 1 : 0) + 1 + (allowSignup ? 1 : 0) === 3 ? "grid-cols-3" : showCodeTab || allowSignup ? "grid-cols-2" : "grid-cols-1"}`}
            >
              {showCodeTab && <TabsTrigger value="code">Código/Usuário</TabsTrigger>}
              <TabsTrigger value="login">{showCodeTab ? "Repres./Admin" : "Confirmar"}</TabsTrigger>
              {allowSignup && <TabsTrigger value="register">Cadastrar</TabsTrigger>}
            </TabsList>
            {showCodeTab && (
              <TabsContent value="code">
                <form onSubmit={handleCodeLogin} className="space-y-4 pt-4">
                  <p className="text-xs text-muted-foreground">
                    Já é cliente? Entre com o <strong>código ou usuário</strong> e a <strong>senha</strong> que seu
                    representante enviou.
                  </p>
                  <div className="grid gap-2">
                    <Label htmlFor="code-login">Código ou usuário</Label>
                    <Input
                      id="code-login"
                      autoFocus
                      value={codeLoginData.codigo}
                      onChange={(e) => setCodeLoginData((p) => ({ ...p, codigo: e.target.value }))}
                      placeholder="Ex: 96133 ou ervadoce"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="code-pwd">Senha</Label>
                    <div className="relative">
                      <Input
                        id="code-pwd"
                        type={showCodePwd ? "text" : "password"}
                        value={codeLoginData.password}
                        onChange={(e) => setCodeLoginData((p) => ({ ...p, password: e.target.value }))}
                        placeholder="Senha enviada pelo representante"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCodePwd((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                        aria-label={showCodePwd ? "Ocultar senha" : "Mostrar senha"}
                      >
                        {showCodePwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Confirmar
                  </Button>
                </form>
              </TabsContent>
            )}
            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-4 pt-4">
                <div className="grid gap-2">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    value={loginData.email}
                    onChange={(e) => setLoginData((p) => ({ ...p, email: e.target.value }))}
                    placeholder="seu@email.com"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="login-password">Senha</Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showLoginPwd ? "text" : "password"}
                      value={loginData.password}
                      onChange={(e) => setLoginData((p) => ({ ...p, password: e.target.value }))}
                      placeholder="••••••"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPwd((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                      aria-label={showLoginPwd ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {showLoginPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Confirmar
                </Button>
                <button
                  type="button"
                  onClick={() => setStep("forgot")}
                  className="block w-full text-center text-sm text-muted-foreground hover:text-foreground hover:underline"
                >
                  Esqueci minha senha
                </button>
              </form>
            </TabsContent>
            <TabsContent value="register">
              <form onSubmit={handleRegister} className="space-y-4 pt-4">
                <div className="grid gap-2">
                  <Label htmlFor="reg-email">Email</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    value={registerData.email}
                    onChange={(e) => setRegisterData((p) => ({ ...p, email: e.target.value }))}
                    placeholder="seu@email.com"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="reg-password">Senha</Label>
                  <div className="relative">
                    <Input
                      id="reg-password"
                      type={showRegPwd ? "text" : "password"}
                      value={registerData.password}
                      onChange={(e) => setRegisterData((p) => ({ ...p, password: e.target.value }))}
                      placeholder="Mín. 8 caracteres, ex: Maria@2026"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPwd((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                      aria-label={showRegPwd ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {showRegPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                    <li>Mínimo de 8 caracteres</li>
                    <li>Letras maiúsculas e minúsculas, números e um símbolo (@ # ! .)</li>
                    <li>Evite senhas comuns como 123456, senha123 ou seunome123</li>
                    <li>Exemplo: <strong>Maria@2026</strong></li>
                  </ul>
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Criar Conta
                </Button>
              </form>
            </TabsContent>
          </Tabs>
          {attendanceUrl && (
            <Button asChild variant="outline" className="mt-4 w-full border-primary/40 text-primary hover:bg-primary/5">
              <a href={attendanceUrl} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="mr-2 h-4 w-4" />
                Não tem cadastro? Fale com nosso atendimento
              </a>
            </Button>
          )}
          </>
        )}

        {step === "forgot" && (
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <p className="text-sm text-muted-foreground">Enviaremos um link no seu email para criar uma nova senha.</p>
            <div className="grid gap-2">
              <Label htmlFor="forgot-email">Email</Label>
              <Input
                id="forgot-email"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="seu@email.com"
                autoFocus
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Enviar link
            </Button>
            <button
              type="button"
              onClick={() => setStep("auth")}
              className="block w-full text-center text-sm text-muted-foreground hover:text-foreground hover:underline"
            >
              Voltar
            </button>
          </form>
        )}

        {step === "profile" && managedCustomer && (
          <p className="text-sm text-muted-foreground">O cadastro é mantido pela loja. Entre em contato com seu representante para solicitar uma correção.</p>
        )}
        {step === "profile" && !managedCustomer && (
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">Preencha seus dados para finalizar o cadastro.</p>

            <div className="grid gap-2">
              <Label htmlFor="prof-name">Nome completo / Razão social *</Label>
              <Input
                id="prof-name"
                value={profileData.name}
                onChange={(e) => setProfileData((p) => ({ ...p, name: e.target.value.toUpperCase() }))}
                placeholder="NOME COMPLETO"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="prof-doc">CPF/CNPJ *</Label>
                <Input
                  id="prof-doc"
                  inputMode="numeric"
                  value={profileData.cpfCnpj}
                  onChange={(e) =>
                    setProfileData((p) => ({ ...p, cpfCnpj: e.target.value.replace(/[^\d./-]/g, "").slice(0, 18) }))
                  }
                  placeholder="Somente números"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="prof-ie">Inscrição Estadual</Label>
                <Input
                  id="prof-ie"
                  value={profileData.ie}
                  onChange={(e) => setProfileData((p) => ({ ...p, ie: e.target.value }))}
                  placeholder="Opcional"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="prof-whatsapp">WhatsApp / Telefone *</Label>
              <Input
                id="prof-whatsapp"
                value={profileData.whatsapp}
                onChange={(e) => setProfileData((p) => ({ ...p, whatsapp: formatPhone(e.target.value) }))}
                placeholder="(47) 99999-9999"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="prof-cep">CEP *</Label>
                <div className="relative">
                  <Input
                    id="prof-cep"
                    value={profileData.cep}
                    onChange={(e) => handleCepChange(e.target.value)}
                    placeholder="00000-000"
                  />
                  {cepLoading && (
                    <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
                  )}
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="prof-uf">UF *</Label>
                <Select value={profileData.uf} onValueChange={(value) => setProfileData((p) => ({ ...p, uf: value }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {brazilianStates.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="prof-city">Cidade *</Label>
                <Input
                  id="prof-city"
                  value={profileData.city}
                  onChange={(e) => setProfileData((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="prof-neighborhood">Bairro *</Label>
                <Input
                  id="prof-neighborhood"
                  value={profileData.neighborhood}
                  onChange={(e) => setProfileData((p) => ({ ...p, neighborhood: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="prof-address">Endereço *</Label>
                <Input
                  id="prof-address"
                  value={profileData.address}
                  onChange={(e) => setProfileData((p) => ({ ...p, address: e.target.value }))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="prof-number">Número *</Label>
                <Input
                  id="prof-number"
                  value={profileData.number}
                  onChange={(e) => setProfileData((p) => ({ ...p, number: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="prof-complement">Complemento</Label>
              <Input
                id="prof-complement"
                value={profileData.complement}
                onChange={(e) => setProfileData((p) => ({ ...p, complement: e.target.value }))}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Salvar e Continuar
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
