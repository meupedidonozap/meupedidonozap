export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          created_at: string
          customer_code: string
          customer_name: string
          details: NonNullable<Json>
          entity: string
          entity_id: string
          id: string
          ref_label: string
          seller_name: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          customer_code?: string
          customer_name?: string
          details?: NonNullable<Json>
          entity: string
          entity_id: string
          id?: string
          ref_label?: string
          seller_name?: string
          store_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          customer_code?: string
          customer_name?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string
          id?: string
          ref_label?: string
          seller_name?: string
          store_id?: string
        }
        Relationships: []
      }
      bling_connections: {
        Row: {
          access_token: string | null
          connected_at: string | null
          expires_at: string | null
          last_customer_sync_at: string | null
          last_product_sync_at: string | null
          pending_product_ids: NonNullable<Json>
          pending_state: string | null
          refresh_token: string | null
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          connected_at?: string | null
          expires_at?: string | null
          last_customer_sync_at?: string | null
          last_product_sync_at?: string | null
          pending_product_ids?: NonNullable<Json>
          pending_state?: string | null
          refresh_token?: string | null
          store_id: string
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          connected_at?: string | null
          expires_at?: string | null
          last_customer_sync_at?: string | null
          last_product_sync_at?: string | null
          pending_product_ids?: NonNullable<Json>
          pending_state?: string | null
          refresh_token?: string | null
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bling_connections_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: true
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          commission_percent: number
          id: string
          name: string
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          commission_percent?: number
          id?: string
          name: string
          sort_order?: number
          store_id: string
        }
        Update: {
          commission_percent?: number
          id?: string
          name?: string
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cep_location_cache: {
        Row: {
          cep: string
          city: string
          created_at: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          cep: string
          city: string
          created_at?: string
          uf: string
        }
        Update: {
          cep?: string
          city?: string
          created_at?: string
          uf?: string
        }
        Relationships: []
      }
      cleaning_appointments: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          notes: string
          quote_id: string | null
          starts_at: string
          status: string
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          notes?: string
          quote_id?: string | null
          starts_at: string
          status?: string
          store_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          notes?: string
          quote_id?: string | null
          starts_at?: string
          status?: string
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_appointments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "cleaning_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_appointments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_catalog: {
        Row: {
          id: string
          kind: string
          mode: string
          price_ready: boolean
          product_id: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind?: string
          mode?: string
          price_ready?: boolean
          product_id: string
          store_id: string
        }
        Update: {
          id?: string
          kind?: string
          mode?: string
          price_ready?: boolean
          product_id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_catalog_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_catalog_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_inventory: {
        Row: {
          created_at: string
          id: string
          min_quantity: number
          name: string
          quantity: number
          store_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          min_quantity?: number
          name: string
          quantity?: number
          store_id: string
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          min_quantity?: number
          name?: string
          quantity?: number
          store_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_inventory_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_ledger: {
        Row: {
          amount: number
          created_at: string
          description: string
          due_date: string
          id: string
          kind: string
          paid_at: string | null
          party: string
          payment_method: string
          purchase_id: string | null
          quote_id: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description: string
          due_date: string
          id?: string
          kind: string
          paid_at?: string | null
          party?: string
          payment_method?: string
          purchase_id?: string | null
          quote_id?: string | null
          store_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          due_date?: string
          id?: string
          kind?: string
          paid_at?: string | null
          party?: string
          payment_method?: string
          purchase_id?: string | null
          quote_id?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_ledger_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: true
            referencedRelation: "cleaning_purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_ledger_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "cleaning_quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_ledger_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_purchases: {
        Row: {
          client_key: string
          created_at: string
          due_date: string
          id: string
          inventory_id: string
          quantity: number
          received_at: string | null
          store_id: string
          supplier: string
          total: number
        }
        ComputedFields: never
        Insert: {
          client_key: string
          created_at?: string
          due_date: string
          id?: string
          inventory_id: string
          quantity: number
          received_at?: string | null
          store_id: string
          supplier: string
          total: number
        }
        Update: {
          client_key?: string
          created_at?: string
          due_date?: string
          id?: string
          inventory_id?: string
          quantity?: number
          received_at?: string | null
          store_id?: string
          supplier?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_purchases_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "cleaning_inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_purchases_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_quotes: {
        Row: {
          accepted_at: string | null
          addons: NonNullable<Json>
          client_key: string
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          notes: string
          number: number
          order_id: string | null
          service_order_id: string | null
          status: string
          store_id: string
          total: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          addons?: NonNullable<Json>
          client_key: string
          created_at?: string
          created_by?: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          notes?: string
          number?: number
          order_id?: string | null
          service_order_id?: string | null
          status?: string
          store_id: string
          total?: number | null
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          addons?: NonNullable<Json>
          client_key?: string
          created_at?: string
          created_by?: string | null
          customer?: NonNullable<Json>
          customer_profile_id?: string
          details?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          notes?: string
          number?: number
          order_id?: string | null
          service_order_id?: string | null
          status?: string
          store_id?: string
          total?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_quotes_customer_profile_id_fkey"
            columns: ["customer_profile_id"]
            isOneToOne: false
            referencedRelation: "customer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_quotes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_quotes_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_quotes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_travel_estimates: {
        Row: {
          base_address: NonNullable<Json>
          created_at: string
          expires_at: string
          id: string
          one_way_meters: number
          site_address: NonNullable<Json>
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_address: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          one_way_meters: number
          site_address: NonNullable<Json>
          store_id: string
          user_id: string
        }
        Update: {
          base_address?: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          one_way_meters?: number
          site_address?: NonNullable<Json>
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_travel_estimates_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          discount_percent: number | null
          discount_value: number | null
          expires_at: string
          id: string
          is_active: boolean
          max_uses: number
          min_order_value: number
          store_id: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          discount_percent?: number | null
          discount_value?: number | null
          expires_at?: string
          id?: string
          is_active?: boolean
          max_uses?: number
          min_order_value?: number
          store_id: string
          used_count?: number
        }
        Update: {
          code?: string
          discount_percent?: number | null
          discount_value?: number | null
          expires_at?: string
          id?: string
          is_active?: boolean
          max_uses?: number
          min_order_value?: number
          store_id?: string
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "coupons_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_addresses: {
        Row: {
          address: string
          cep: string
          city: string
          complement: string
          created_at: string
          id: string
          label: string
          neighborhood: string
          number: string
          store_id: string
          uf: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          cep: string
          city: string
          complement?: string
          created_at?: string
          id?: string
          label?: string
          neighborhood: string
          number: string
          store_id: string
          uf: string
          user_id: string
        }
        Update: {
          address?: string
          cep?: string
          city?: string
          complement?: string
          created_at?: string
          id?: string
          label?: string
          neighborhood?: string
          number?: string
          store_id?: string
          uf?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_geo_changes: {
        Row: {
          changed_by: string
          created_at: string
          customer_code: string | null
          customer_name: string | null
          customer_profile_id: string
          distance_meters: number | null
          id: string
          new_address: string | null
          new_lat: number
          new_lng: number
          notes: string | null
          old_address: string | null
          old_lat: number | null
          old_lng: number | null
          reason: string | null
          seller_code: string | null
          seller_name: string | null
          store_id: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by: string
          created_at?: string
          customer_code?: string | null
          customer_name?: string | null
          customer_profile_id: string
          distance_meters?: number | null
          id?: string
          new_address?: string | null
          new_lat: number
          new_lng: number
          notes?: string | null
          old_address?: string | null
          old_lat?: number | null
          old_lng?: number | null
          reason?: string | null
          seller_code?: string | null
          seller_name?: string | null
          store_id: string
          visit_id?: string | null
        }
        Update: {
          changed_by?: string
          created_at?: string
          customer_code?: string | null
          customer_name?: string | null
          customer_profile_id?: string
          distance_meters?: number | null
          id?: string
          new_address?: string | null
          new_lat?: number
          new_lng?: number
          notes?: string | null
          old_address?: string | null
          old_lat?: number | null
          old_lng?: number | null
          reason?: string | null
          seller_code?: string | null
          seller_name?: string | null
          store_id?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_geo_changes_customer_profile_id_fkey"
            columns: ["customer_profile_id"]
            isOneToOne: false
            referencedRelation: "customer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_geo_changes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_geo_changes_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "customer_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_invoice_items: {
        Row: {
          cfop: string | null
          cliente_codigo: string
          comissao_valor: number
          created_at: string
          data_emissao: string | null
          external_key: string
          id: string
          invoice_key: string
          produto_codigo: string
          quantidade: number
          store_id: string
          valor_total: number
          valor_unitario: number
          vendedor_codigo: string
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          cliente_codigo?: string
          comissao_valor?: number
          created_at?: string
          data_emissao?: string | null
          external_key: string
          id?: string
          invoice_key: string
          produto_codigo: string
          quantidade?: number
          store_id: string
          valor_total?: number
          valor_unitario?: number
          vendedor_codigo?: string
        }
        Update: {
          cfop?: string | null
          cliente_codigo?: string
          comissao_valor?: number
          created_at?: string
          data_emissao?: string | null
          external_key?: string
          id?: string
          invoice_key?: string
          produto_codigo?: string
          quantidade?: number
          store_id?: string
          valor_total?: number
          valor_unitario?: number
          vendedor_codigo?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_invoice_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_invoices: {
        Row: {
          base_icms: number
          base_st: number
          chave_nfe: string | null
          cliente_codigo: string
          condicao_pagamento_codigo: string | null
          created_at: string
          data_emissao: string | null
          data_entrega: string | null
          external_key: string
          filial_codigo: string
          id: string
          mensagem_nota_fiscal: string | null
          numero: string
          pedido_codigo: string
          peso_total_bruto: number
          peso_total_liquido: number
          serie: string
          status: string
          store_id: string
          tipo_frete: string | null
          total_quantidade_un_1_faturada: number
          transportadora_codigo: string | null
          updated_at: string
          valor_total_desconto: number
          valor_total_despesas: number
          valor_total_frete: number
          valor_total_icms: number
          valor_total_ipi: number
          valor_total_nota_fiscal: number
          valor_total_produtos: number
          valor_total_seguro: number
          valor_total_st: number
          vendedor_codigo: string
        }
        ComputedFields: never
        Insert: {
          base_icms?: number
          base_st?: number
          chave_nfe?: string | null
          cliente_codigo?: string
          condicao_pagamento_codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_entrega?: string | null
          external_key: string
          filial_codigo?: string
          id?: string
          mensagem_nota_fiscal?: string | null
          numero?: string
          pedido_codigo?: string
          peso_total_bruto?: number
          peso_total_liquido?: number
          serie?: string
          status?: string
          store_id: string
          tipo_frete?: string | null
          total_quantidade_un_1_faturada?: number
          transportadora_codigo?: string | null
          updated_at?: string
          valor_total_desconto?: number
          valor_total_despesas?: number
          valor_total_frete?: number
          valor_total_icms?: number
          valor_total_ipi?: number
          valor_total_nota_fiscal?: number
          valor_total_produtos?: number
          valor_total_seguro?: number
          valor_total_st?: number
          vendedor_codigo?: string
        }
        Update: {
          base_icms?: number
          base_st?: number
          chave_nfe?: string | null
          cliente_codigo?: string
          condicao_pagamento_codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_entrega?: string | null
          external_key?: string
          filial_codigo?: string
          id?: string
          mensagem_nota_fiscal?: string | null
          numero?: string
          pedido_codigo?: string
          peso_total_bruto?: number
          peso_total_liquido?: number
          serie?: string
          status?: string
          store_id?: string
          tipo_frete?: string | null
          total_quantidade_un_1_faturada?: number
          transportadora_codigo?: string | null
          updated_at?: string
          valor_total_desconto?: number
          valor_total_despesas?: number
          valor_total_frete?: number
          valor_total_icms?: number
          valor_total_ipi?: number
          valor_total_nota_fiscal?: number
          valor_total_produtos?: number
          valor_total_seguro?: number
          valor_total_st?: number
          vendedor_codigo?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_invoices_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_profiles: {
        Row: {
          address: string
          approval_status: string
          cep: string
          city: string
          cliente_classificacao_codigo: string | null
          cliente_grupo_codigo: string | null
          cnae: string | null
          complement: string | null
          condicao_pagamento_codigo: string | null
          cpf_cnpj: string
          created_at: string
          customer_code: string
          data_fundacao: string | null
          data_ultima_compra: string | null
          email_nfe: string | null
          endereco_entrega_bairro: string | null
          endereco_entrega_cep: string | null
          endereco_entrega_cidade: string | null
          endereco_entrega_complemento: string | null
          endereco_entrega_numero: string | null
          endereco_entrega_rua: string | null
          endereco_entrega_uf: string | null
          erp_error: string | null
          erp_sent_at: string | null
          estado_codigo_ibge: string | null
          estado_entrega_codigo_ibge: string | null
          fisica_juridica: string | null
          forma_pagamento_codigo: string | null
          frete_codigo: string | null
          frete_redespacho: string | null
          geo_attempted_at: string | null
          geo_error: string | null
          geo_formatted: string | null
          geo_lat: number | null
          geo_lng: number | null
          geo_status: string | null
          grupo_tributario_codigo: string | null
          id: string
          ie: string | null
          inscricao_municipal: string | null
          inscricao_rural: string | null
          is_active: boolean
          municipio_codigo_ibge: string | null
          municipio_entrega_codigo_ibge: string | null
          name: string
          neighborhood: string
          no_discount: boolean
          nome_fantasia: string | null
          number: string
          observacao: string | null
          price_table: number | null
          regiao_venda_codigo: string | null
          regime_tributario: string | null
          rg: string | null
          seller_code: string
          site: string | null
          situacao: string | null
          store_id: string
          suframa: string | null
          telefone_geral_2: string | null
          tipo: string | null
          total_limite_credito: number | null
          transportadora: string | null
          transportadora_redespacho: string | null
          uf: string
          updated_at: string
          user_id: string | null
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          approval_status?: string
          cep?: string
          city?: string
          cliente_classificacao_codigo?: string | null
          cliente_grupo_codigo?: string | null
          cnae?: string | null
          complement?: string | null
          condicao_pagamento_codigo?: string | null
          cpf_cnpj?: string
          created_at?: string
          customer_code?: string
          data_fundacao?: string | null
          data_ultima_compra?: string | null
          email_nfe?: string | null
          endereco_entrega_bairro?: string | null
          endereco_entrega_cep?: string | null
          endereco_entrega_cidade?: string | null
          endereco_entrega_complemento?: string | null
          endereco_entrega_numero?: string | null
          endereco_entrega_rua?: string | null
          endereco_entrega_uf?: string | null
          erp_error?: string | null
          erp_sent_at?: string | null
          estado_codigo_ibge?: string | null
          estado_entrega_codigo_ibge?: string | null
          fisica_juridica?: string | null
          forma_pagamento_codigo?: string | null
          frete_codigo?: string | null
          frete_redespacho?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_formatted?: string | null
          geo_lat?: number | null
          geo_lng?: number | null
          geo_status?: string | null
          grupo_tributario_codigo?: string | null
          id?: string
          ie?: string | null
          inscricao_municipal?: string | null
          inscricao_rural?: string | null
          is_active?: boolean
          municipio_codigo_ibge?: string | null
          municipio_entrega_codigo_ibge?: string | null
          name?: string
          neighborhood?: string
          no_discount?: boolean
          nome_fantasia?: string | null
          number?: string
          observacao?: string | null
          price_table?: number | null
          regiao_venda_codigo?: string | null
          regime_tributario?: string | null
          rg?: string | null
          seller_code?: string
          site?: string | null
          situacao?: string | null
          store_id: string
          suframa?: string | null
          telefone_geral_2?: string | null
          tipo?: string | null
          total_limite_credito?: number | null
          transportadora?: string | null
          transportadora_redespacho?: string | null
          uf?: string
          updated_at?: string
          user_id?: string | null
          whatsapp?: string
        }
        Update: {
          address?: string
          approval_status?: string
          cep?: string
          city?: string
          cliente_classificacao_codigo?: string | null
          cliente_grupo_codigo?: string | null
          cnae?: string | null
          complement?: string | null
          condicao_pagamento_codigo?: string | null
          cpf_cnpj?: string
          created_at?: string
          customer_code?: string
          data_fundacao?: string | null
          data_ultima_compra?: string | null
          email_nfe?: string | null
          endereco_entrega_bairro?: string | null
          endereco_entrega_cep?: string | null
          endereco_entrega_cidade?: string | null
          endereco_entrega_complemento?: string | null
          endereco_entrega_numero?: string | null
          endereco_entrega_rua?: string | null
          endereco_entrega_uf?: string | null
          erp_error?: string | null
          erp_sent_at?: string | null
          estado_codigo_ibge?: string | null
          estado_entrega_codigo_ibge?: string | null
          fisica_juridica?: string | null
          forma_pagamento_codigo?: string | null
          frete_codigo?: string | null
          frete_redespacho?: string | null
          geo_attempted_at?: string | null
          geo_error?: string | null
          geo_formatted?: string | null
          geo_lat?: number | null
          geo_lng?: number | null
          geo_status?: string | null
          grupo_tributario_codigo?: string | null
          id?: string
          ie?: string | null
          inscricao_municipal?: string | null
          inscricao_rural?: string | null
          is_active?: boolean
          municipio_codigo_ibge?: string | null
          municipio_entrega_codigo_ibge?: string | null
          name?: string
          neighborhood?: string
          no_discount?: boolean
          nome_fantasia?: string | null
          number?: string
          observacao?: string | null
          price_table?: number | null
          regiao_venda_codigo?: string | null
          regime_tributario?: string | null
          rg?: string | null
          seller_code?: string
          site?: string | null
          situacao?: string | null
          store_id?: string
          suframa?: string | null
          telefone_geral_2?: string | null
          tipo?: string | null
          total_limite_credito?: number | null
          transportadora?: string | null
          transportadora_redespacho?: string | null
          uf?: string
          updated_at?: string
          user_id?: string | null
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_profiles_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_title_boletos: {
        Row: {
          created_at: string
          file_name: string
          pdf_base64: string
          title_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name?: string
          pdf_base64: string
          title_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          file_name?: string
          pdf_base64?: string
          title_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_title_boletos_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: true
            referencedRelation: "customer_titles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_titles: {
        Row: {
          cliente_codigo: string
          codigo: string | null
          created_at: string
          data_emissao: string | null
          data_quitacao: string | null
          data_vencimento: string | null
          external_key: string
          filial_codigo: string | null
          has_boleto: boolean
          id: string
          nota_fiscal_numero: string | null
          nota_fiscal_serie: string | null
          parcela: string | null
          pedido_codigo: string | null
          status: string
          store_id: string
          updated_at: string
          valor_comissao: number
          valor_juros: number
          valor_pago: number
          valor_pago_liquido: number | null
          valor_saldo: number
          valor_total: number
          vendedor_codigo: string
        }
        ComputedFields: never
        Insert: {
          cliente_codigo?: string
          codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_quitacao?: string | null
          data_vencimento?: string | null
          external_key: string
          filial_codigo?: string | null
          has_boleto?: boolean
          id?: string
          nota_fiscal_numero?: string | null
          nota_fiscal_serie?: string | null
          parcela?: string | null
          pedido_codigo?: string | null
          status?: string
          store_id: string
          updated_at?: string
          valor_comissao?: number
          valor_juros?: number
          valor_pago?: number
          valor_pago_liquido?: number | null
          valor_saldo?: number
          valor_total?: number
          vendedor_codigo?: string
        }
        Update: {
          cliente_codigo?: string
          codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_quitacao?: string | null
          data_vencimento?: string | null
          external_key?: string
          filial_codigo?: string | null
          has_boleto?: boolean
          id?: string
          nota_fiscal_numero?: string | null
          nota_fiscal_serie?: string | null
          parcela?: string | null
          pedido_codigo?: string | null
          status?: string
          store_id?: string
          updated_at?: string
          valor_comissao?: number
          valor_juros?: number
          valor_pago?: number
          valor_pago_liquido?: number | null
          valor_saldo?: number
          valor_total?: number
          vendedor_codigo?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_titles_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_visits: {
        Row: {
          checked_in_at: string
          checked_out_at: string | null
          checkin_lat: number | null
          checkin_lng: number | null
          checkout_lat: number | null
          checkout_lng: number | null
          checkout_notes: string | null
          checkout_reason: string | null
          created_at: string
          customer_profile_id: string
          distance_meters_at_checkin: number | null
          duration_seconds: number | null
          id: string
          out_of_range_notes: string | null
          out_of_range_reason: string | null
          seller_code: string | null
          seller_user_id: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          checked_out_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkout_lat?: number | null
          checkout_lng?: number | null
          checkout_notes?: string | null
          checkout_reason?: string | null
          created_at?: string
          customer_profile_id: string
          distance_meters_at_checkin?: number | null
          duration_seconds?: number | null
          id?: string
          out_of_range_notes?: string | null
          out_of_range_reason?: string | null
          seller_code?: string | null
          seller_user_id: string
          store_id: string
          updated_at?: string
        }
        Update: {
          checked_in_at?: string
          checked_out_at?: string | null
          checkin_lat?: number | null
          checkin_lng?: number | null
          checkout_lat?: number | null
          checkout_lng?: number | null
          checkout_notes?: string | null
          checkout_reason?: string | null
          created_at?: string
          customer_profile_id?: string
          distance_meters_at_checkin?: number | null
          duration_seconds?: number | null
          id?: string
          out_of_range_notes?: string | null
          out_of_range_reason?: string | null
          seller_code?: string | null
          seller_user_id?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_visits_customer_profile_id_fkey"
            columns: ["customer_profile_id"]
            isOneToOne: false
            referencedRelation: "customer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_visits_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      erp_order_items: {
        Row: {
          cliente_codigo: string
          created_at: string
          id: string
          order_key: string
          percentual_desconto: number
          produto_codigo: string
          produto_descricao: string | null
          quantidade: number
          quantidade_faturada: number
          status: string | null
          store_id: string
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          cliente_codigo?: string
          created_at?: string
          id?: string
          order_key: string
          percentual_desconto?: number
          produto_codigo?: string
          produto_descricao?: string | null
          quantidade?: number
          quantidade_faturada?: number
          status?: string | null
          store_id: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          cliente_codigo?: string
          created_at?: string
          id?: string
          order_key?: string
          percentual_desconto?: number
          produto_codigo?: string
          produto_descricao?: string | null
          quantidade?: number
          quantidade_faturada?: number
          status?: string | null
          store_id?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "erp_order_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      erp_orders: {
        Row: {
          cliente_codigo: string
          codigo: string
          codigo_importacao: string
          condicao_pagamento_codigo: string | null
          created_at: string
          data_emissao: string | null
          data_entrega: string | null
          data_faturamento: string | null
          external_key: string
          filial_codigo: string
          id: string
          nf_cancelada: string | null
          nota_fiscal_numero: string | null
          observacao: string | null
          operacao_codigo: string | null
          ordem_faturamento: string | null
          pedido_origem: string | null
          pedido_televendas: boolean
          quantidade_total: number
          status: string
          store_id: string
          tabela_preco_codigo: string | null
          televendas_codigo: string | null
          updated_at: string
          valor_desconto: number
          valor_faturado: number
          valor_total: number
          vendedor_codigo: string
        }
        ComputedFields: never
        Insert: {
          cliente_codigo?: string
          codigo?: string
          codigo_importacao?: string
          condicao_pagamento_codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_entrega?: string | null
          data_faturamento?: string | null
          external_key: string
          filial_codigo?: string
          id?: string
          nf_cancelada?: string | null
          nota_fiscal_numero?: string | null
          observacao?: string | null
          operacao_codigo?: string | null
          ordem_faturamento?: string | null
          pedido_origem?: string | null
          pedido_televendas?: boolean
          quantidade_total?: number
          status?: string
          store_id: string
          tabela_preco_codigo?: string | null
          televendas_codigo?: string | null
          updated_at?: string
          valor_desconto?: number
          valor_faturado?: number
          valor_total?: number
          vendedor_codigo?: string
        }
        Update: {
          cliente_codigo?: string
          codigo?: string
          codigo_importacao?: string
          condicao_pagamento_codigo?: string | null
          created_at?: string
          data_emissao?: string | null
          data_entrega?: string | null
          data_faturamento?: string | null
          external_key?: string
          filial_codigo?: string
          id?: string
          nf_cancelada?: string | null
          nota_fiscal_numero?: string | null
          observacao?: string | null
          operacao_codigo?: string | null
          ordem_faturamento?: string | null
          pedido_origem?: string | null
          pedido_televendas?: boolean
          quantidade_total?: number
          status?: string
          store_id?: string
          tabela_preco_codigo?: string | null
          televendas_codigo?: string | null
          updated_at?: string
          valor_desconto?: number
          valor_faturado?: number
          valor_total?: number
          vendedor_codigo?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_notification_log: {
        Row: {
          created_at: string
          id: string
          kind: string
          sent_on: string
          store_id: string
          title_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          sent_on?: string
          store_id: string
          title_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          sent_on?: string
          store_id?: string
          title_id?: string
        }
        Relationships: []
      }
      food_items: {
        Row: {
          category_id: string | null
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          preparation_time: number
          price: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          preparation_time?: number
          price?: number
          store_id: string
        }
        Update: {
          category_id?: string | null
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          preparation_time?: number
          price?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredient_categories: {
        Row: {
          category_id: string
          ingredient_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          ingredient_id: string
        }
        Update: {
          category_id?: string
          ingredient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_categories_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          created_at: string
          extra_price: number
          id: string
          is_active: boolean
          name: string
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extra_price?: number
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          extra_price?: number
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_create_errors: {
        Row: {
          created_at: string
          error_code: string | null
          error_message: string
          id: string
          payload_summary: NonNullable<Json>
          store_id: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          error_message?: string
          id?: string
          payload_summary?: NonNullable<Json>
          store_id: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error_code?: string | null
          error_message?: string
          id?: string
          payload_summary?: NonNullable<Json>
          store_id?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      orders: {
        Row: {
          bling_attempts: number
          bling_error: string | null
          bling_order_id: string | null
          bling_sent_at: string | null
          client_order_id: string | null
          created_at: string
          customer: NonNullable<Json>
          delivery_fee: number
          delivery_shift: string
          discount: number
          erp_error: string | null
          erp_order_code: string | null
          erp_sent_at: string | null
          id: string
          items: NonNullable<Json>
          items_diff: NonNullable<Json>
          observations: string | null
          order_number: number
          origem: string
          original_items: Json | null
          paid_at: string | null
          payment_environment: string | null
          payment_error: string | null
          payment_manual_record: Json | null
          payment_method: string
          payment_session_id: string | null
          payment_status: string
          shipping_code: string | null
          shipping_deadline: number | null
          shipping_service: string | null
          shipping_tracking: string | null
          status: string
          stock_log: NonNullable<Json>
          store_id: string
          subtotal: number
          superfrete_error: string | null
          superfrete_id: string | null
          superfrete_status: string | null
          total: number
          user_id: string | null
          xml_downloaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          bling_attempts?: number
          bling_error?: string | null
          bling_order_id?: string | null
          bling_sent_at?: string | null
          client_order_id?: string | null
          created_at?: string
          customer?: NonNullable<Json>
          delivery_fee?: number
          delivery_shift?: string
          discount?: number
          erp_error?: string | null
          erp_order_code?: string | null
          erp_sent_at?: string | null
          id?: string
          items?: NonNullable<Json>
          items_diff?: NonNullable<Json>
          observations?: string | null
          order_number?: number
          origem?: string
          original_items?: Json | null
          paid_at?: string | null
          payment_environment?: string | null
          payment_error?: string | null
          payment_manual_record?: Json | null
          payment_method?: string
          payment_session_id?: string | null
          payment_status?: string
          shipping_code?: string | null
          shipping_deadline?: number | null
          shipping_service?: string | null
          shipping_tracking?: string | null
          status?: string
          stock_log?: NonNullable<Json>
          store_id: string
          subtotal?: number
          superfrete_error?: string | null
          superfrete_id?: string | null
          superfrete_status?: string | null
          total?: number
          user_id?: string | null
          xml_downloaded_at?: string | null
        }
        Update: {
          bling_attempts?: number
          bling_error?: string | null
          bling_order_id?: string | null
          bling_sent_at?: string | null
          client_order_id?: string | null
          created_at?: string
          customer?: NonNullable<Json>
          delivery_fee?: number
          delivery_shift?: string
          discount?: number
          erp_error?: string | null
          erp_order_code?: string | null
          erp_sent_at?: string | null
          id?: string
          items?: NonNullable<Json>
          items_diff?: NonNullable<Json>
          observations?: string | null
          order_number?: number
          origem?: string
          original_items?: Json | null
          paid_at?: string | null
          payment_environment?: string | null
          payment_error?: string | null
          payment_manual_record?: Json | null
          payment_method?: string
          payment_session_id?: string | null
          payment_status?: string
          shipping_code?: string | null
          shipping_deadline?: number | null
          shipping_service?: string | null
          shipping_tracking?: string | null
          status?: string
          stock_log?: NonNullable<Json>
          store_id?: string
          subtotal?: number
          superfrete_error?: string | null
          superfrete_id?: string | null
          superfrete_status?: string | null
          total?: number
          user_id?: string | null
          xml_downloaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizza_borders: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          price: number
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          price?: number
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      pizza_flavors: {
        Row: {
          category_id: string | null
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          store_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          store_id: string
        }
        Update: {
          category_id?: string | null
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizza_flavors_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pizza_flavors_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      pizza_sizes: {
        Row: {
          id: string
          is_active: boolean
          max_flavors: number
          name: string
          price: number
          sort_order: number
          store_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          is_active?: boolean
          max_flavors?: number
          name: string
          price?: number
          sort_order?: number
          store_id: string
        }
        Update: {
          id?: string
          is_active?: boolean
          max_flavors?: number
          name?: string
          price?: number
          sort_order?: number
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pizza_sizes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      product_assembly: {
        Row: {
          allow_border: boolean
          allow_observation: boolean
          created_at: string
          default_ingredient_ids: string[]
          limits_by_variant: NonNullable<Json>
          mode: string
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_border?: boolean
          allow_observation?: boolean
          created_at?: string
          default_ingredient_ids?: string[]
          limits_by_variant?: NonNullable<Json>
          mode?: string
          product_id: string
          updated_at?: string
        }
        Update: {
          allow_border?: boolean
          allow_observation?: boolean
          created_at?: string
          default_ingredient_ids?: string[]
          limits_by_variant?: NonNullable<Json>
          mode?: string
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_assembly_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          id: string
          image_url: string
          label: string | null
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_url: string
          label?: string | null
          product_id: string
          sort_order?: number
        }
        Update: {
          id?: string
          image_url?: string
          label?: string | null
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_kit_items: {
        Row: {
          component_product_id: string
          created_at: string
          id: string
          kit_product_id: string
          quantity: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          component_product_id: string
          created_at?: string
          id?: string
          kit_product_id: string
          quantity?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          component_product_id?: string
          created_at?: string
          id?: string
          kit_product_id?: string
          quantity?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_kit_items_component_product_id_fkey"
            columns: ["component_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_kit_items_kit_product_id_fkey"
            columns: ["kit_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color: string | null
          id: string
          price: number
          price_table_1: number
          price_table_11: number
          price_table_3: number
          price_table_4: number
          price_table_8: number
          price_table_9: number
          price_table_res: number | null
          product_id: string
          size: string | null
          sku: string
          stock: number
          suggested_price: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          id?: string
          price?: number
          price_table_1?: number
          price_table_11?: number
          price_table_3?: number
          price_table_4?: number
          price_table_8?: number
          price_table_9?: number
          price_table_res?: number | null
          product_id: string
          size?: string | null
          sku?: string
          stock?: number
          suggested_price?: number
        }
        Update: {
          color?: string | null
          id?: string
          price?: number
          price_table_1?: number
          price_table_11?: number
          price_table_3?: number
          price_table_4?: number
          price_table_8?: number
          price_table_9?: number
          price_table_res?: number | null
          product_id?: string
          size?: string | null
          sku?: string
          stock?: number
          suggested_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_wishlist: {
        Row: {
          created_at: string
          customer_name: string
          customer_profile_id: string | null
          email: string | null
          id: string
          product_code: string
          product_id: string
          product_name: string
          push_notified_at: string | null
          store_id: string
          user_id: string | null
          whatsapp: string | null
          whatsapp_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name?: string
          customer_profile_id?: string | null
          email?: string | null
          id?: string
          product_code?: string
          product_id: string
          product_name?: string
          push_notified_at?: string | null
          store_id: string
          user_id?: string | null
          whatsapp?: string | null
          whatsapp_sent_at?: string | null
        }
        Update: {
          created_at?: string
          customer_name?: string
          customer_profile_id?: string | null
          email?: string | null
          id?: string
          product_code?: string
          product_id?: string
          product_name?: string
          push_notified_at?: string | null
          store_id?: string
          user_id?: string | null
          whatsapp?: string | null
          whatsapp_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_wishlist_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_wishlist_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_price: number
          bling_code: string | null
          category_id: string | null
          code: string
          created_at: string
          description: string
          duration_minutes: number
          group_id: string | null
          has_variants: boolean
          id: string
          image_url: string | null
          is_active: boolean
          is_kit: boolean
          name: string
          price_table_1: number
          price_table_11: number
          price_table_3: number
          price_table_4: number
          price_table_8: number
          price_table_9: number
          price_table_res: number | null
          stock: number
          store_id: string
          suggested_price: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          bling_code?: string | null
          category_id?: string | null
          code?: string
          created_at?: string
          description?: string
          duration_minutes?: number
          group_id?: string | null
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_kit?: boolean
          name: string
          price_table_1?: number
          price_table_11?: number
          price_table_3?: number
          price_table_4?: number
          price_table_8?: number
          price_table_9?: number
          price_table_res?: number | null
          stock?: number
          store_id: string
          suggested_price?: number
          unit?: string
        }
        Update: {
          base_price?: number
          bling_code?: string | null
          category_id?: string | null
          code?: string
          created_at?: string
          description?: string
          duration_minutes?: number
          group_id?: string | null
          has_variants?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_kit?: boolean
          name?: string
          price_table_1?: number
          price_table_11?: number
          price_table_3?: number
          price_table_4?: number
          price_table_8?: number
          price_table_9?: number
          price_table_res?: number | null
          stock?: number
          store_id?: string
          suggested_price?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          customer_profile_id: string | null
          endpoint: string
          id: string
          is_active: boolean
          kind: string
          last_used_at: string
          p256dh: string
          seller_id: string | null
          store_id: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          customer_profile_id?: string | null
          endpoint: string
          id?: string
          is_active?: boolean
          kind?: string
          last_used_at?: string
          p256dh: string
          seller_id?: string | null
          store_id: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          customer_profile_id?: string | null
          endpoint?: string
          id?: string
          is_active?: boolean
          kind?: string
          last_used_at?: string
          p256dh?: string
          seller_id?: string | null
          store_id?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      restaurant_tables: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string | null
          number: number
          seats: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          number: number
          seats?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          number?: number
          seats?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      salon_appointments: {
        Row: {
          created_at: string
          customer_name: string
          customer_whatsapp: string | null
          ends_at: string
          id: string
          notes: string | null
          order_id: string | null
          professional_id: string
          service_id: string | null
          starts_at: string
          status: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name: string
          customer_whatsapp?: string | null
          ends_at: string
          id?: string
          notes?: string | null
          order_id?: string | null
          professional_id: string
          service_id?: string | null
          starts_at: string
          status?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_name?: string
          customer_whatsapp?: string | null
          ends_at?: string
          id?: string
          notes?: string | null
          order_id?: string | null
          professional_id?: string
          service_id?: string | null
          starts_at?: string
          status?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_appointments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salon_appointments_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "salon_professionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salon_appointments_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_professionals: {
        Row: {
          bio: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          photo_url: string | null
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          photo_url?: string | null
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          photo_url?: string | null
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_professionals_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_service_professionals: {
        Row: {
          professional_id: string
          service_id: string
        }
        ComputedFields: never
        Insert: {
          professional_id: string
          service_id: string
        }
        Update: {
          professional_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_service_professionals_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "salon_professionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salon_service_professionals_service_id_products_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      salon_services: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          price: number
          sort_order: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          price?: number
          sort_order?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salon_services_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      service_orders: {
        Row: {
          created_at: string
          customer: NonNullable<Json>
          discount: number
          extra_items: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          observations: string | null
          order_id: string | null
          os_number: number
          paid_at: string | null
          status: string
          store_id: string
          subtotal: number
          total: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer?: NonNullable<Json>
          discount?: number
          extra_items?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          observations?: string | null
          order_id?: string | null
          os_number?: number
          paid_at?: string | null
          status?: string
          store_id: string
          subtotal?: number
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          customer?: NonNullable<Json>
          discount?: number
          extra_items?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          observations?: string | null
          order_id?: string | null
          os_number?: number
          paid_at?: string | null
          status?: string
          store_id?: string
          subtotal?: number
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_admins: {
        Row: {
          created_at: string
          id: string
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          store_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_admins_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sellers: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          store_id: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          store_id: string
          whatsapp: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          store_id?: string
          whatsapp?: string
        }
        Relationships: []
      }
      store_users: {
        Row: {
          can_change_price_table: boolean
          can_manage_categories: boolean
          can_manage_customers: boolean
          can_manage_discounts: boolean
          can_manage_orders: boolean
          can_manage_products: boolean
          can_manage_service_orders: boolean
          can_manage_tables: boolean
          can_manage_technical_materials: boolean
          can_view_atendimento: boolean
          can_view_customers: boolean
          can_view_discounts: boolean
          can_view_orders: boolean
          can_view_service_orders: boolean
          can_view_wishlist: boolean
          created_at: string
          email: string
          erp_code: string | null
          id: string
          is_active: boolean
          name: string
          role: string
          seller_codes: string[]
          seller_id: string | null
          store_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_change_price_table?: boolean
          can_manage_categories?: boolean
          can_manage_customers?: boolean
          can_manage_discounts?: boolean
          can_manage_orders?: boolean
          can_manage_products?: boolean
          can_manage_service_orders?: boolean
          can_manage_tables?: boolean
          can_manage_technical_materials?: boolean
          can_view_atendimento?: boolean
          can_view_customers?: boolean
          can_view_discounts?: boolean
          can_view_orders?: boolean
          can_view_service_orders?: boolean
          can_view_wishlist?: boolean
          created_at?: string
          email?: string
          erp_code?: string | null
          id?: string
          is_active?: boolean
          name?: string
          role?: string
          seller_codes?: string[]
          seller_id?: string | null
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_change_price_table?: boolean
          can_manage_categories?: boolean
          can_manage_customers?: boolean
          can_manage_discounts?: boolean
          can_manage_orders?: boolean
          can_manage_products?: boolean
          can_manage_service_orders?: boolean
          can_manage_tables?: boolean
          can_manage_technical_materials?: boolean
          can_view_atendimento?: boolean
          can_view_customers?: boolean
          can_view_discounts?: boolean
          can_view_orders?: boolean
          can_view_service_orders?: boolean
          can_view_wishlist?: boolean
          created_at?: string
          email?: string
          erp_code?: string | null
          id?: string
          is_active?: boolean
          name?: string
          role?: string
          seller_codes?: string[]
          seller_id?: string | null
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_users_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "store_sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_users_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_visits: {
        Row: {
          id: string
          ip_hash: string | null
          page: string | null
          store_id: string
          user_agent: string | null
          visited_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          ip_hash?: string | null
          page?: string | null
          store_id: string
          user_agent?: string | null
          visited_at?: string
        }
        Update: {
          id?: string
          ip_hash?: string | null
          page?: string | null
          store_id?: string
          user_agent?: string | null
          visited_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_visits_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string | null
          banner: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          license_expires_at: string | null
          logo: string | null
          name: string
          phone: string | null
          settings: NonNullable<Json>
          slug: string
          sort_order: number
          type: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          banner?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_expires_at?: string | null
          logo?: string | null
          name: string
          phone?: string | null
          settings?: NonNullable<Json>
          slug: string
          sort_order?: number
          type?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          banner?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          license_expires_at?: string | null
          logo?: string | null
          name?: string
          phone?: string | null
          settings?: NonNullable<Json>
          slug?: string
          sort_order?: number
          type?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      tab_items: {
        Row: {
          border: Json | null
          code: string
          created_at: string
          id: string
          image: string | null
          ingredients: NonNullable<Json>
          name: string
          observation: string | null
          paid_order_id: string | null
          product_id: string | null
          quantity: number
          removed_ingredients: NonNullable<Json>
          status: string
          tab_id: string
          unit_price: number
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          border?: Json | null
          code?: string
          created_at?: string
          id?: string
          image?: string | null
          ingredients?: NonNullable<Json>
          name: string
          observation?: string | null
          paid_order_id?: string | null
          product_id?: string | null
          quantity?: number
          removed_ingredients?: NonNullable<Json>
          status?: string
          tab_id: string
          unit_price?: number
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          border?: Json | null
          code?: string
          created_at?: string
          id?: string
          image?: string | null
          ingredients?: NonNullable<Json>
          name?: string
          observation?: string | null
          paid_order_id?: string | null
          product_id?: string | null
          quantity?: number
          removed_ingredients?: NonNullable<Json>
          status?: string
          tab_id?: string
          unit_price?: number
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: []
      }
      table_sessions: {
        Row: {
          closed_at: string | null
          created_at: string
          id: string
          opened_at: string
          opened_by: string | null
          status: string
          store_id: string
          table_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          opened_by?: string | null
          status?: string
          store_id: string
          table_id: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          id?: string
          opened_at?: string
          opened_by?: string | null
          status?: string
          store_id?: string
          table_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      table_tabs: {
        Row: {
          created_at: string
          id: string
          label: string | null
          number: number
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          number: number
          session_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          number?: number
          session_id?: string
        }
        Relationships: []
      }
      technical_materials: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          media: NonNullable<Json>
          product_ids: string[]
          sort_order: number
          store_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          media?: NonNullable<Json>
          product_ids?: string[]
          sort_order?: number
          store_id: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          media?: NonNullable<Json>
          product_ids?: string[]
          sort_order?: number
          store_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "technical_materials_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_order_stock: {
        Args: { _items: Json; _sign: number; _store_id: string }
        Returns: undefined
      }
      attendance_history_summary: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: Json
      }
      audit_actor_name: {
        Args: { _store: string; _uid: string }
        Returns: string
      }
      can_change_order_price_table: {
        Args: { _store_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_product_images: {
        Args: { _user_id: string }
        Returns: boolean
      }
      can_read_erp_item: {
        Args: {
          _item_customer: string
          _order_key: string
          _store_id: string
          _user_id: string
        }
        Returns: boolean
      }
      can_view_product_catalog: {
        Args: { _product_id: string }
        Returns: boolean
      }
      can_view_store_catalog: { Args: { _store_id: string }; Returns: boolean }
      cleaning_accept_quote: {
        Args: { p_expected_total: number; p_id: string }
        Returns: {
          accepted_at: string | null
          addons: NonNullable<Json>
          client_key: string
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          notes: string
          number: number
          order_id: string | null
          service_order_id: string | null
          status: string
          store_id: string
          total: number | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_admin: { Args: { p_store: string }; Returns: boolean }
      cleaning_appointment_action: {
        Args: {
          p_end?: string
          p_id: string
          p_start?: string
          p_status: string
        }
        Returns: {
          created_at: string
          ends_at: string
          id: string
          notes: string
          quote_id: string | null
          starts_at: string
          status: string
          store_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_busy: {
        Args: { p_from: string; p_store: string; p_to: string }
        Returns: {
          ends_at: string
          starts_at: string
        }[]
      }
      cleaning_create_quote: {
        Args: {
          p_input: Json
          p_key: string
          p_profile: string
          p_store: string
        }
        Returns: {
          accepted_at: string | null
          addons: NonNullable<Json>
          client_key: string
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          notes: string
          number: number
          order_id: string | null
          service_order_id: string | null
          status: string
          store_id: string
          total: number | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_create_quote_base: {
        Args: {
          p_input: Json
          p_key: string
          p_profile: string
          p_store: string
        }
        Returns: {
          accepted_at: string | null
          addons: NonNullable<Json>
          client_key: string
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          notes: string
          number: number
          order_id: string | null
          service_order_id: string | null
          status: string
          store_id: string
          total: number | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_purchase: {
        Args: {
          p_due: string
          p_inventory: string
          p_key: string
          p_quantity: number
          p_store: string
          p_supplier: string
          p_total: number
        }
        Returns: {
          client_key: string
          created_at: string
          due_date: string
          id: string
          inventory_id: string
          quantity: number
          received_at: string | null
          store_id: string
          supplier: string
          total: number
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_receive_purchase: {
        Args: { p_id: string }
        Returns: {
          client_key: string
          created_at: string
          due_date: string
          id: string
          inventory_id: string
          quantity: number
          received_at: string | null
          store_id: string
          supplier: string
          total: number
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_review_quote: {
        Args: { p_id: string; p_total: number }
        Returns: {
          accepted_at: string | null
          addons: NonNullable<Json>
          client_key: string
          created_at: string
          created_by: string | null
          customer: NonNullable<Json>
          customer_profile_id: string
          details: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          notes: string
          number: number
          order_id: string | null
          service_order_id: string | null
          status: string
          store_id: string
          total: number | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_quotes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_save_catalog: {
        Args: {
          p_id: string
          p_image?: string
          p_kind: string
          p_mode: string
          p_name: string
          p_price: number
          p_ready: boolean
          p_store: string
        }
        Returns: string
      }
      cleaning_save_estimate_settings: {
        Args: { p_settings: Json; p_store: string }
        Returns: Json
      }
      cleaning_schedule: {
        Args: {
          p_end: string
          p_notes?: string
          p_quote: string
          p_start: string
          p_store: string
        }
        Returns: {
          created_at: string
          ends_at: string
          id: string
          notes: string
          quote_id: string | null
          starts_at: string
          status: string
          store_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "cleaning_appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cleaning_valid_address: { Args: { a: Json }; Returns: boolean }
      client_invoice_analytics: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: Json
      }
      client_lifecycle_days: {
        Args: { p_store_id: string; p_to: string }
        Returns: Json
      }
      client_mix_analytics: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: Json
      }
      client_mix_summary: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: {
          categoria: string
          cliente_codigo: string
          notas: number
          quantidade: number
          valor: number
          vendedor_codigo: string
        }[]
      }
      client_product_summary: {
        Args: { p_from: string; p_store_id: string; p_to: string }
        Returns: {
          categoria: string
          clientes: number
          produto_codigo: string
          produto_nome: string
          quantidade: number
          valor: number
          vendedor_codigo: string
        }[]
      }
      confirm_external_order_customer: {
        Args: {
          p_customer_code?: string
          p_error?: string
          p_order_code: string
          p_order_id: string
          p_profile_id: string
        }
        Returns: Json
      }
      dicolore_access_targets: {
        Args: { p_codes?: string[]; p_limit?: number }
        Returns: {
          customer_code: string
          existing_account_id: string
          profile_id: string
          store_id: string
        }[]
      }
      dicolore_legacy_customer: { Args: { _user_id: string }; Returns: boolean }
      dicolore_legacy_customer_account: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      find_customer_by_document: {
        Args: { p_doc: string; p_store_id: string }
        Returns: {
          customer_code: string
          name: string
          seller_code: string
          seller_name: string
        }[]
      }
      get_order_recipients: {
        Args: { p_seller_code: string; p_store_id: string }
        Returns: {
          id: string
          kind: string
          name: string
          whatsapp: string
        }[]
      }
      has_any_store_access: {
        Args: { _store_id: string; _user_id: string }
        Returns: boolean
      }
      has_customer_portfolio_access: {
        Args: { _customer_code: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      has_invoice_seller_access: {
        Args: { _seller_code: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      has_store_permission: {
        Args: { _permission: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      is_own_customer_code: {
        Args: { _code: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user_id: string }; Returns: boolean }
      is_store_admin: {
        Args: { _store_id: string; _user_id: string }
        Returns: boolean
      }
      is_store_manager: {
        Args: { _store_id: string; _user_id: string }
        Returns: boolean
      }
      is_store_seller_code: {
        Args: { _code: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      is_televendas_operator_order: {
        Args: { _order_key: string; _store_id: string; _user_id: string }
        Returns: boolean
      }
      link_dicolore_customer_access: {
        Args: {
          p_account_id: string
          p_customer_code: string
          p_profile_id: string
        }
        Returns: boolean
      }
      mpz_customer_error: { Args: { c: Json }; Returns: string }
      mpz_managed_customer_store: {
        Args: { _store_id: string }
        Returns: boolean
      }
      mpz_prospect_registration_error: { Args: { c: Json }; Returns: string }
      mpz_valid_document: { Args: { value: string }; Returns: boolean }
      order_items_diff: {
        Args: { _cur: Json; _log: Json; _orig: Json }
        Returns: Json
      }
      order_reserves_stock: { Args: { _status: string }; Returns: boolean }
      portfolio_customer_keys: {
        Args: { _user_id: string }
        Returns: {
          customer_code: string
          store_id: string
        }[]
      }
      recalculate_customer_order: {
        Args: {
          p_discount: number
          p_items: Json
          p_order_id: string
          p_table: number
        }
        Returns: {
          bling_attempts: number
          bling_error: string | null
          bling_order_id: string | null
          bling_sent_at: string | null
          client_order_id: string | null
          created_at: string
          customer: NonNullable<Json>
          delivery_fee: number
          delivery_shift: string
          discount: number
          erp_error: string | null
          erp_order_code: string | null
          erp_sent_at: string | null
          id: string
          items: NonNullable<Json>
          items_diff: NonNullable<Json>
          observations: string | null
          order_number: number
          origem: string
          original_items: Json | null
          paid_at: string | null
          payment_environment: string | null
          payment_error: string | null
          payment_manual_record: Json | null
          payment_method: string
          payment_session_id: string | null
          payment_status: string
          shipping_code: string | null
          shipping_deadline: number | null
          shipping_service: string | null
          shipping_tracking: string | null
          status: string
          stock_log: NonNullable<Json>
          store_id: string
          subtotal: number
          superfrete_error: string | null
          superfrete_id: string | null
          superfrete_status: string | null
          total: number
          user_id: string | null
          xml_downloaded_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_manual_order_payment: {
        Args: { p_method: string; p_note?: string; p_order_id: string }
        Returns: Json
      }
      save_attendance_settings: {
        Args: { p_settings: Json; p_store_id: string }
        Returns: Json
      }
      save_client_analytics_settings: {
        Args: { p_settings: Json; p_store_id: string }
        Returns: Json
      }
      set_dicolore_order_responsible: {
        Args: {
          p_expected_customer: Json
          p_order_id: string
          p_store_user_id: string
        }
        Returns: {
          bling_attempts: number
          bling_error: string | null
          bling_order_id: string | null
          bling_sent_at: string | null
          client_order_id: string | null
          created_at: string
          customer: NonNullable<Json>
          delivery_fee: number
          delivery_shift: string
          discount: number
          erp_error: string | null
          erp_order_code: string | null
          erp_sent_at: string | null
          id: string
          items: NonNullable<Json>
          items_diff: NonNullable<Json>
          observations: string | null
          order_number: number
          origem: string
          original_items: Json | null
          paid_at: string | null
          payment_environment: string | null
          payment_error: string | null
          payment_manual_record: Json | null
          payment_method: string
          payment_session_id: string | null
          payment_status: string
          shipping_code: string | null
          shipping_deadline: number | null
          shipping_service: string | null
          shipping_tracking: string | null
          status: string
          stock_log: NonNullable<Json>
          store_id: string
          subtotal: number
          superfrete_error: string | null
          superfrete_id: string | null
          superfrete_status: string | null
          total: number
          user_id: string | null
          xml_downloaded_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_connected_users: {
        Args: { p_store_id: string }
        Returns: {
          connected_since: string
          customer_code: string
          kind: string
          last_activity: string
          name: string
          role: string
          session_count: number
          user_agent: string
          user_id: string
        }[]
      }
      store_disconnect_user: {
        Args: { p_store_id: string; p_user_id: string }
        Returns: number
      }
      store_reserved_stock: {
        Args: { _store_id: string }
        Returns: {
          product_id: string
          qty: number
          variant_id: string
        }[]
      }
      store_tracks_stock: { Args: { _store_id: string }; Returns: boolean }
      title_sale_representative_keys: {
        Args: { _user_id: string }
        Returns: {
          seller_code: string
          store_id: string
        }[]
      }
      update_store_group_discount_rules: {
        Args: { p_rules: Json; p_store_id: string }
        Returns: undefined
      }
      upsert_customer_push_subscription: {
        Args: {
          p_auth: string
          p_endpoint: string
          p_p256dh: string
          p_store_id: string
          p_user_agent: string
        }
        Returns: string
      }
      upsert_push_subscription:
        | {
            Args: {
              p_auth: string
              p_endpoint: string
              p_p256dh: string
              p_seller_id: string
              p_store_id: string
              p_user_agent: string
            }
            Returns: string
          }
        | {
            Args: {
              p_auth: string
              p_endpoint: string
              p_kind?: string
              p_p256dh: string
              p_seller_id: string
              p_store_id: string
              p_user_agent: string
            }
            Returns: string
          }
      validate_coupon: {
        Args: { _code: string; _store_id: string; _subtotal: number }
        Returns: Json
      }
      wishlist_in_scope: {
        Args: {
          _email: string
          _profile_id: string
          _store_id: string
          _user_id: string
          _whatsapp: string
          _wish_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
