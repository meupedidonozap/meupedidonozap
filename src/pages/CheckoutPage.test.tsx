import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CheckoutPage from './CheckoutPage';

const fixture = vi.hoisted(() => ({
  loading: false,
  save: vi.fn(),
  clear: vi.fn(),
  emptyCart: undefined as undefined | (() => void),
  store: { id: 'store-test', slug: 'dicolore', name: 'DiColore', type: 'LOJA', settings: { offersDelivery: false } },
  item: { productId: 'product-test', name: 'Produto teste', code: '100', price: 10, quantity: 2 },
  profile: { id: 'profile-test', customerCode: '98442', name: 'Cliente teste', cpfCnpj: '52998224725', whatsapp: '47999999999', cep: '89201000', uf: 'SC', city: 'Joinville', neighborhood: 'Centro', address: 'Rua Teste', number: '10', paymentFormaCodigo: '4', paymentCondicaoCodigo: '58' },
}));
vi.mock('@/hooks/useStores', () => ({ useStoreBySlug: () => ({ data: fixture.store, isLoading: fixture.loading }) }));
vi.mock('@/hooks/useDataVersionSync', () => ({ useDataVersionSync: vi.fn(), ensureLatestDataVersion: vi.fn().mockResolvedValue(false) }));
vi.mock('@/hooks/useOrders', () => ({ useCreateOrder: () => ({ mutateAsync: fixture.save }) }));
vi.mock('@/hooks/useProducts', () => ({ useProducts: () => ({ data: [] }), mapProduct: vi.fn() }));
vi.mock('@/lib/quoteEditing', () => ({ useEditingQuote: () => null, setEditingQuote: vi.fn() }));
vi.mock('@/contexts/CartContext', async () => {
  const { useState } = await import('react');
  return { useCart: () => {
    const [items, setItems] = useState([fixture.item]);
    fixture.emptyCart = () => setItems([]);
    return {
      cart: { items, subtotal: 20, total: 20, quantityDiscount: 0, couponDiscount: 0 }, itemDiscounts: {},
      clearCart: () => { fixture.clear(); setItems([]); },
      updateQuantity: vi.fn(), removeItem: vi.fn(), setStoreId: vi.fn(), setDiscountsBlocked: vi.fn(),
      setCustomerPriceTable: vi.fn(), setDiscountRules: vi.fn(), revalidatePrices: vi.fn(),
    };
  } };
});
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-test', email: 'test@example.com' }, loading: false }) }));
vi.mock('@/hooks/useActiveCustomerProfile', () => ({ useActiveCustomerProfile: () => ({
  profile: fixture.profile, profileLoading: false, isSellerMode: false, selectedCustomer: null,
  selectCustomer: vi.fn(), clearSelectedCustomer: vi.fn(), seller: { loading: false, accessError: null },
}) }));
vi.mock('@/hooks/useCustomerAddresses', () => ({ useCustomerAddresses: () => ({ data: [] }) }));
vi.mock('@/hooks/useStoreSellers', () => ({ useStoreSellers: () => ({ data: [{ id: 'rep-test', name: 'Representante teste', whatsapp: '47999999999' }], isLoading: false }) }));
vi.mock('@/hooks/useOrderRecipients', () => ({ useOrderRecipients: () => ({ data: [], isLoading: false, isError: false }) }));
vi.mock('@/hooks/useCheckoutRecipient', () => ({ useCheckoutRecipient: () => ['rep-test', vi.fn()] }));
vi.mock('@/hooks/useCustomerProfile', () => ({ useUpsertCustomerProfile: () => ({ mutateAsync: vi.fn() }), mapProfile: vi.fn() }));
vi.mock('@/hooks/useStoreOpen', () => ({ useStoreOpen: () => ({ open: true }) }));
vi.mock('@/hooks/useProductKits', () => ({ useStoreKitMap: () => ({ data: {} }) }));
vi.mock('@/lib/networkFailure', () => ({ hasConnection: vi.fn().mockResolvedValue(true), isNetworkFailure: () => false }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn(), functions: { invoke: vi.fn() } } }));
vi.mock('@/components/DicoloreMenu', () => ({ default: () => null }));
vi.mock('@/components/FinancialAlertBanner', () => ({ default: () => null }));
vi.mock('@/components/PendingOrdersCard', () => ({ default: () => null }));
vi.mock('@/components/ClosedBanner', () => ({ default: () => null }));
vi.mock('@/components/CustomerAuthDialog', () => ({ default: () => null }));
vi.mock('@/components/SellerCustomerDialog', () => ({ default: () => null }));

function view() {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/dicolore/checkout']}><CheckoutPage /></MemoryRouter>
  </QueryClientProvider>;
}
beforeEach(() => {
  fixture.loading = false;
  fixture.save.mockReset().mockResolvedValue({ id: 'saved-test', order_number: 1378, status: 'pendente' });
  fixture.clear.mockClear();
});
afterEach(cleanup);

describe('Checkout hook order regression', () => {
  it('keeps the page usable when loading ends and when the cart becomes empty', async () => {
    fixture.loading = true;
    const page = render(view());
    fixture.loading = false;
    page.rerender(view());
    expect(await screen.findByRole('heading', { name: 'Dados do Cliente' })).toBeInTheDocument();
    act(() => fixture.emptyCart?.());
    expect(screen.getByRole('heading', { name: 'Carrinho vazio' })).toBeInTheDocument();
  });

  it('shows the saved-order WhatsApp confirmation after saving and clearing the cart', async () => {
    render(view());
    const send = await screen.findByRole('button', { name: 'Enviar pelo WhatsApp' });
    fireEvent.click(send);
    await waitFor(() => expect(fixture.save).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: 'Pedido salvo!' })).toBeInTheDocument();
    expect(fixture.clear).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Abrir WhatsApp de Representante teste' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Carrinho vazio' })).not.toBeInTheDocument();
  });
});