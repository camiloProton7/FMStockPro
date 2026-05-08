export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string
          avatar_url: string | null
          role: "admin" | "manager" | "operator" | "pos_operator" | "viewer"
          phone: string | null
          warehouse_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name: string
          avatar_url?: string | null
          role?: "admin" | "manager" | "operator" | "pos_operator" | "viewer"
          phone?: string | null
          warehouse_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          full_name?: string
          avatar_url?: string | null
          role?: "admin" | "manager" | "operator" | "pos_operator" | "viewer"
          phone?: string | null
          warehouse_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_profiles_warehouse"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          }
        ]
      }
      warehouses: {
        Row: {
          id: string
          name: string
          type: "main" | "satellite"
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          type?: "main" | "satellite"
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          type?: "main" | "satellite"
          created_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          name: string
          warehouse_id: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          warehouse_id: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          warehouse_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          }
        ]
      }
      products: {
        Row: {
          id: string
          sku: string
          name: string
          description: string | null
          price: number
          cost: number
          category_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          sku: string
          name: string
          description?: string | null
          price?: number
          cost?: number
          category_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          sku?: string
          name?: string
          description?: string | null
          price?: number
          cost?: number
          category_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          }
        ]
      }
      inventory: {
        Row: {
          id: string
          product_id: string
          warehouse_id: string
          quantity: number
          min_stock: number
          updated_at: string
        }
        Insert: {
          id?: string
          product_id: string
          warehouse_id: string
          quantity?: number
          min_stock?: number
          updated_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          warehouse_id?: string
          quantity?: number
          min_stock?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          }
        ]
      }
      customers: {
        Row: {
          id: string
          name: string
          doc_type: string
          doc_number: string
          phone: string | null
          email: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          doc_type?: string
          doc_number: string
          phone?: string | null
          email?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          doc_type?: string
          doc_number?: string
          phone?: string | null
          email?: string | null
          created_at?: string
        }
        Relationships: []
      }
      sales: {
        Row: {
          id: string
          pos_warehouse_id: string
          customer_id: string | null
          total: number
          status: "pending" | "paid" | "credit"
          created_at: string
        }
        Insert: {
          id?: string
          pos_warehouse_id: string
          customer_id?: string | null
          total?: number
          status?: "pending" | "paid" | "credit"
          created_at?: string
        }
        Update: {
          id?: string
          pos_warehouse_id?: string
          customer_id?: string | null
          total?: number
          status?: "pending" | "paid" | "credit"
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_pos_warehouse_id_fkey"
            columns: ["pos_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          }
        ]
      }
      sale_items: {
        Row: {
          id: string
          sale_id: string
          product_id: string
          quantity: number
          unit_price: number
          subtotal: number
        }
        Insert: {
          id?: string
          sale_id: string
          product_id: string
          quantity: number
          unit_price: number
        }
        Update: {
          id?: string
          sale_id?: string
          product_id?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          }
        ]
      }
      payments: {
        Row: {
          id: string
          sale_id: string
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount: number
          reference: string | null
          created_at: string
        }
        Insert: {
          id?: string
          sale_id: string
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount: number
          reference?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          sale_id?: string
          method?: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount?: number
          reference?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          }
        ]
      }
      payment_splits: {
        Row: {
          id: string
          payment_id: string
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount: number
        }
        Insert: {
          id?: string
          payment_id: string
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount: number
        }
        Update: {
          id?: string
          payment_id?: string
          method?: "cash" | "card" | "transfer" | "nequi" | "mixed"
          amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_splits_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          }
        ]
      }
      credits: {
        Row: {
          id: string
          sale_id: string
          customer_id: string
          total_amount: number
          remaining: number
          status: "active" | "paid"
          created_at: string
        }
        Insert: {
          id?: string
          sale_id: string
          customer_id: string
          total_amount: number
          remaining: number
          status?: "active" | "paid"
          created_at?: string
        }
        Update: {
          id?: string
          sale_id?: string
          customer_id?: string
          total_amount?: number
          remaining?: number
          status?: "active" | "paid"
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credits_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credits_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          }
        ]
      }
      credit_payments: {
        Row: {
          id: string
          credit_id: string
          amount: number
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          created_at: string
        }
        Insert: {
          id?: string
          credit_id: string
          amount: number
          method: "cash" | "card" | "transfer" | "nequi" | "mixed"
          created_at?: string
        }
        Update: {
          id?: string
          credit_id?: string
          amount?: number
          method?: "cash" | "card" | "transfer" | "nequi" | "mixed"
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_payments_credit_id_fkey"
            columns: ["credit_id"]
            isOneToOne: false
            referencedRelation: "credits"
            referencedColumns: ["id"]
          }
        ]
      }
      inventory_transfers: {
        Row: {
          id: string
          from_warehouse_id: string
          to_warehouse_id: string
          product_id: string
          quantity: number
          status: "pending" | "in_transit" | "completed" | "cancelled"
          created_by: string | null
          received_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          from_warehouse_id: string
          to_warehouse_id: string
          product_id: string
          quantity: number
          status?: "pending" | "in_transit" | "completed" | "cancelled"
          created_by?: string | null
          received_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          from_warehouse_id?: string
          to_warehouse_id?: string
          product_id?: string
          quantity?: number
          status?: "pending" | "in_transit" | "completed" | "cancelled"
          created_by?: string | null
          received_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transfers_from_warehouse_id_fkey"
            columns: ["from_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfers_to_warehouse_id_fkey"
            columns: ["to_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transfers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          }
        ]
      }
      defect_products: {
        Row: {
          id: string
          product_id: string
          warehouse_id: string
          reason: string
          status: "pending" | "repaired" | "discarded"
          repaired_at: string | null
          discarded_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          warehouse_id: string
          reason: string
          status?: "pending" | "repaired" | "discarded"
          repaired_at?: string | null
          discarded_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          warehouse_id?: string
          reason?: string
          status?: "pending" | "repaired" | "discarded"
          repaired_at?: string | null
          discarded_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "defect_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_products_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          }
        ]
      }
      telegram_users: {
        Row: {
          telegram_id: number
          chat_id: number
          user_id: string | null
          verification_code: string | null
          is_linked: boolean
          subscribed_alerts: boolean
          created_at: string
          linked_at: string | null
        }
        Insert: {
          telegram_id: number
          chat_id: number
          user_id?: string | null
          verification_code?: string | null
          is_linked?: boolean
          subscribed_alerts?: boolean
          created_at?: string
          linked_at?: string | null
        }
        Update: {
          telegram_id?: number
          chat_id?: number
          user_id?: string | null
          verification_code?: string | null
          is_linked?: boolean
          subscribed_alerts?: boolean
          created_at?: string
          linked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {}
    Functions: {
      get_user_warehouse_id: {
        Args: Record<string, never>
        Returns: string | null
      }
      is_main_warehouse_user: {
        Args: Record<string, never>
        Returns: boolean
      }
      can_access_warehouse: {
        Args: { wid: string }
        Returns: boolean
      }
      get_user_role: {
        Args: Record<string, never>
        Returns: "admin" | "manager" | "operator" | "pos_operator" | "viewer" | null
      }
      is_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      update_updated_at_column: {
        Args: Record<string, never>
        Returns: unknown
      }
      handle_new_user: {
        Args: Record<string, never>
        Returns: unknown
      }
      update_credit_on_payment: {
        Args: Record<string, never>
        Returns: unknown
      }
      touch_inventory_updated_at: {
        Args: Record<string, never>
        Returns: unknown
      }
      process_transfer_receipt: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
    }
    Enums: {
      user_role: "admin" | "manager" | "operator" | "pos_operator" | "viewer"
      warehouse_type: "main" | "satellite"
      sale_status: "pending" | "paid" | "credit"
      payment_method: "cash" | "card" | "transfer" | "nequi" | "mixed"
      credit_status: "active" | "paid"
      transfer_status: "pending" | "in_transit" | "completed" | "cancelled"
      defect_status: "pending" | "repaired" | "discarded"
    }
    CompositeTypes: {}
  }
}

type PublicSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  PublicTableNameOrOptions extends
    | keyof (PublicSchema["Tables"] & PublicSchema["Views"])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions["schema"]]["Tables"] & Database[PublicTableNameOrOptions["schema"]]["Views"])
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions["schema"]]["Tables"] & Database[PublicTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])
    ? (PublicSchema["Tables"] & PublicSchema["Views"])[PublicTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  PublicEnumNameOrOptions extends
    | keyof PublicSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = PublicEnumNameOrOptions extends { schema: keyof Database }
  ? Database[PublicEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : PublicEnumNameOrOptions extends keyof PublicSchema["Enums"]
    ? PublicSchema["Enums"][PublicEnumNameOrOptions]
    : never
