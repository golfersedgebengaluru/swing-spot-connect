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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      admin_config: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      advance_transactions: {
        Row: {
          amount: number
          city: string
          created_at: string
          created_by: string | null
          currency: string | null
          customer_id: string | null
          description: string | null
          entity_type: string
          id: string
          source_id: string | null
          source_type: string
          transaction_type: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          city: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_id?: string | null
          description?: string | null
          entity_type?: string
          id?: string
          source_id?: string | null
          source_type?: string
          transaction_type?: string
          vendor_id?: string | null
        }
        Update: {
          amount?: number
          city?: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_id?: string | null
          description?: string | null
          entity_type?: string
          id?: string
          source_id?: string | null
          source_type?: string
          transaction_type?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "advance_transactions_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      auto_gift_rules: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          max_per_user: number
          name: string
          reward_description: string | null
          reward_name: string
          sort_order: number
          trigger_date: string | null
          trigger_event: string
          trigger_event_id: string | null
          trigger_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_per_user?: number
          name: string
          reward_description?: string | null
          reward_name: string
          sort_order?: number
          trigger_date?: string | null
          trigger_event?: string
          trigger_event_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_per_user?: number
          name?: string
          reward_description?: string | null
          reward_name?: string
          sort_order?: number
          trigger_date?: string | null
          trigger_event?: string
          trigger_event_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_gift_rules_trigger_event_id_fkey"
            columns: ["trigger_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_blockout_google_events: {
        Row: {
          blockout_id: string | null
          calendar_id: string
          city: string
          created_at: string
          event_id: string
          id: string
          series_id: string | null
          synced_version: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blockout_id?: string | null
          calendar_id: string
          city: string
          created_at?: string
          event_id: string
          id?: string
          series_id?: string | null
          synced_version?: string
          updated_at?: string
        }
        Update: {
          blockout_id?: string | null
          calendar_id?: string
          city?: string
          created_at?: string
          event_id?: string
          id?: string
          series_id?: string | null
          synced_version?: string
          updated_at?: string
        }
        Relationships: []
      }
      bay_blockout_series: {
        Row: {
          bay_id: string | null
          city: string
          created_at: string
          created_by: string | null
          days_of_week: number[]
          end_local: string
          ends_on: string | null
          id: string
          reason: string
          skipped_dates: string[]
          start_local: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          bay_id?: string | null
          city: string
          created_at?: string
          created_by?: string | null
          days_of_week: number[]
          end_local: string
          ends_on?: string | null
          id?: string
          reason?: string
          skipped_dates?: string[]
          start_local: string
          starts_on: string
        }
        Update: {
          bay_id?: string | null
          city?: string
          created_at?: string
          created_by?: string | null
          days_of_week?: number[]
          end_local?: string
          ends_on?: string | null
          id?: string
          reason?: string
          skipped_dates?: string[]
          start_local?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "bay_blockout_series_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_blockouts: {
        Row: {
          bay_id: string | null
          city: string
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          reason: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          bay_id?: string | null
          city: string
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          reason?: string
          start_time: string
        }
        Update: {
          bay_id?: string | null
          city?: string
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          reason?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "bay_blockouts_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_config: {
        Row: {
          availability_source: string
          calendar_email: string | null
          cancellation_fee_pct: number
          city: string
          close_time: string
          created_at: string
          id: string
          is_active: boolean
          membership_hours_auto_expire: boolean
          open_time: string
          timezone: string
          updated_at: string
          weekend_rate_peak_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          availability_source?: string
          calendar_email?: string | null
          cancellation_fee_pct?: number
          city: string
          close_time?: string
          created_at?: string
          id?: string
          is_active?: boolean
          membership_hours_auto_expire?: boolean
          open_time?: string
          timezone?: string
          updated_at?: string
          weekend_rate_peak_enabled?: boolean
        }
        Update: {
          availability_source?: string
          calendar_email?: string | null
          cancellation_fee_pct?: number
          city?: string
          close_time?: string
          created_at?: string
          id?: string
          is_active?: boolean
          membership_hours_auto_expire?: boolean
          open_time?: string
          timezone?: string
          updated_at?: string
          weekend_rate_peak_enabled?: boolean
        }
        Relationships: []
      }
      bay_holds: {
        Row: {
          bay_id: string
          city: string
          created_at: string
          end_time: string
          expires_at: string
          id: string
          razorpay_order_id: string | null
          released_at: string | null
          start_time: string
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          city: string
          created_at?: string
          end_time: string
          expires_at: string
          id?: string
          razorpay_order_id?: string | null
          released_at?: string | null
          start_time: string
        }
        Update: {
          bay_id?: string
          city?: string
          created_at?: string
          end_time?: string
          expires_at?: string
          id?: string
          razorpay_order_id?: string | null
          released_at?: string | null
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "bay_holds_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_holidays: {
        Row: {
          bay_id: string | null
          city: string
          created_at: string
          holiday_date: string
          id: string
          label: string
        }
        ComputedFields: never
        Insert: {
          bay_id?: string | null
          city: string
          created_at?: string
          holiday_date: string
          id?: string
          label?: string
        }
        Update: {
          bay_id?: string | null
          city?: string
          created_at?: string
          holiday_date?: string
          id?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "bay_holidays_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_hours_overrides: {
        Row: {
          bay_id: string
          close_time: string | null
          created_at: string
          day_of_week: number
          id: string
          open_time: string | null
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          close_time?: string | null
          created_at?: string
          day_of_week: number
          id?: string
          open_time?: string | null
        }
        Update: {
          bay_id?: string
          close_time?: string | null
          created_at?: string
          day_of_week?: number
          id?: string
          open_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bay_hours_overrides_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_peak_hours: {
        Row: {
          bay_id: string
          created_at: string
          day_of_week: number | null
          id: string
          peak_end: string
          peak_start: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          created_at?: string
          day_of_week?: number | null
          id?: string
          peak_end: string
          peak_start: string
          sort_order?: number
        }
        Update: {
          bay_id?: string
          created_at?: string
          day_of_week?: number | null
          id?: string
          peak_end?: string
          peak_start?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "bay_peak_hours_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
        ]
      }
      bay_pricing: {
        Row: {
          bay_type: string
          city: string
          created_at: string
          currency: string
          day_type: string
          id: string
          label: string
          price_per_hour: number
          service_product_id: string | null
          session_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bay_type?: string
          city: string
          created_at?: string
          currency?: string
          day_type?: string
          id?: string
          label?: string
          price_per_hour?: number
          service_product_id?: string | null
          session_type?: string
          updated_at?: string
        }
        Update: {
          bay_type?: string
          city?: string
          created_at?: string
          currency?: string
          day_type?: string
          id?: string
          label?: string
          price_per_hour?: number
          service_product_id?: string | null
          session_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bay_pricing_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bay_pricing_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      bays: {
        Row: {
          bay_type: string
          calendar_email: string | null
          city: string
          close_time: string
          coaching_cancellation_refund_hours: number
          coaching_hours: number
          coaching_mode: string
          created_at: string
          currency: string
          extended_close_time: string | null
          extended_hours_enabled: boolean
          extended_open_time: string | null
          id: string
          is_active: boolean
          member_hours_enabled: boolean
          member_hours_rate: number
          name: string
          open_time: string
          peak_end: string | null
          peak_start: string | null
          sort_order: number
          updated_at: string
          weekly_off_days: number[]
        }
        ComputedFields: never
        Insert: {
          bay_type?: string
          calendar_email?: string | null
          city: string
          close_time?: string
          coaching_cancellation_refund_hours?: number
          coaching_hours?: number
          coaching_mode?: string
          created_at?: string
          currency?: string
          extended_close_time?: string | null
          extended_hours_enabled?: boolean
          extended_open_time?: string | null
          id?: string
          is_active?: boolean
          member_hours_enabled?: boolean
          member_hours_rate?: number
          name: string
          open_time?: string
          peak_end?: string | null
          peak_start?: string | null
          sort_order?: number
          updated_at?: string
          weekly_off_days?: number[]
        }
        Update: {
          bay_type?: string
          calendar_email?: string | null
          city?: string
          close_time?: string
          coaching_cancellation_refund_hours?: number
          coaching_hours?: number
          coaching_mode?: string
          created_at?: string
          currency?: string
          extended_close_time?: string | null
          extended_hours_enabled?: boolean
          extended_open_time?: string | null
          id?: string
          is_active?: boolean
          member_hours_enabled?: boolean
          member_hours_rate?: number
          name?: string
          open_time?: string
          peak_end?: string | null
          peak_start?: string | null
          sort_order?: number
          updated_at?: string
          weekly_off_days?: number[]
        }
        Relationships: []
      }
      booking_cancellation_receipts: {
        Row: {
          actor_id: string
          booking_id: string
          created_at: string
          disposition: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          booking_id: string
          created_at?: string
          disposition: string
          result: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          booking_id?: string
          created_at?: string
          disposition?: string
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "booking_cancellation_receipts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_credit_checkouts: {
        Row: {
          booking_id: string | null
          city: string
          created_at: string
          credit_amount: number
          currency: string
          customer_id: string
          expires_at: string
          gateway_amount: number
          id: string
          order_ref: string | null
          payload: NonNullable<Json>
          refund_claimed_at: string | null
          resolution: string | null
          status: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          city: string
          created_at?: string
          credit_amount: number
          currency: string
          customer_id: string
          expires_at?: string
          gateway_amount: number
          id: string
          order_ref?: string | null
          payload: NonNullable<Json>
          refund_claimed_at?: string | null
          resolution?: string | null
          status?: string
          total_amount: number
        }
        Update: {
          booking_id?: string | null
          city?: string
          created_at?: string
          credit_amount?: number
          currency?: string
          customer_id?: string
          expires_at?: string
          gateway_amount?: number
          id?: string
          order_ref?: string | null
          payload?: NonNullable<Json>
          refund_claimed_at?: string | null
          resolution?: string | null
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "booking_credit_checkouts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_date_changes: {
        Row: {
          booking_id: string
          changed_by: string
          city: string
          created_at: string
          id: string
          new_end: string
          new_start: string
          old_end: string
          old_start: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          changed_by: string
          city: string
          created_at?: string
          id?: string
          new_end: string
          new_start: string
          old_end: string
          old_start: string
          reason: string
        }
        Update: {
          booking_id?: string
          changed_by?: string
          city?: string
          created_at?: string
          id?: string
          new_end?: string
          new_start?: string
          old_end?: string
          old_start?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_date_changes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          bay_id: string | null
          billing_status: string
          calendar_event_id: string | null
          city: string
          coach_name: string | null
          corporate_account_id: string | null
          corporate_invoice_id: string | null
          created_at: string
          duration_minutes: number
          end_time: string
          id: string
          invoice_id: string | null
          manual_invoice_origin_id: string | null
          note: string | null
          num_players: number | null
          parent_booking_id: string | null
          session_type: string
          start_time: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bay_id?: string | null
          billing_status?: string
          calendar_event_id?: string | null
          city: string
          coach_name?: string | null
          corporate_account_id?: string | null
          corporate_invoice_id?: string | null
          created_at?: string
          duration_minutes: number
          end_time: string
          id?: string
          invoice_id?: string | null
          manual_invoice_origin_id?: string | null
          note?: string | null
          num_players?: number | null
          parent_booking_id?: string | null
          session_type?: string
          start_time: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bay_id?: string | null
          billing_status?: string
          calendar_event_id?: string | null
          city?: string
          coach_name?: string | null
          corporate_account_id?: string | null
          corporate_invoice_id?: string | null
          created_at?: string
          duration_minutes?: number
          end_time?: string
          id?: string
          invoice_id?: string | null
          manual_invoice_origin_id?: string | null
          note?: string | null
          num_players?: number | null
          parent_booking_id?: string | null
          session_type?: string
          start_time?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_corporate_invoice_id_fkey"
            columns: ["corporate_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_parent_booking_id_fkey"
            columns: ["parent_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      city_cost_price_access: {
        Row: {
          city: string
          enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          city: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          city?: string
          enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      city_invoice_profiles: {
        Row: {
          address_line2: string
          authorised_signatory_name: string
          bank_account_holder: string
          bank_account_no: string
          bank_branch: string
          bank_ifsc: string
          bank_name: string
          bank_swift: string
          brand_color: string
          cin: string
          city: string
          copy_labels: NonNullable<Json>
          country: string
          created_at: string
          declaration: string
          default_place_of_supply: string
          due_date_offset_days: number
          einvoice_enabled: boolean
          email: string
          jurisdiction: string
          msme_no: string
          pan: string
          payment_instructions: string
          payment_terms_label: string
          phone: string
          pincode: string
          reverse_charge_default: boolean
          show_signature: boolean
          show_upi_qr: boolean
          signature_url: string
          trade_name: string
          updated_at: string
          upi_id: string
          website: string
        }
        ComputedFields: never
        Insert: {
          address_line2?: string
          authorised_signatory_name?: string
          bank_account_holder?: string
          bank_account_no?: string
          bank_branch?: string
          bank_ifsc?: string
          bank_name?: string
          bank_swift?: string
          brand_color?: string
          cin?: string
          city: string
          copy_labels?: NonNullable<Json>
          country?: string
          created_at?: string
          declaration?: string
          default_place_of_supply?: string
          due_date_offset_days?: number
          einvoice_enabled?: boolean
          email?: string
          jurisdiction?: string
          msme_no?: string
          pan?: string
          payment_instructions?: string
          payment_terms_label?: string
          phone?: string
          pincode?: string
          reverse_charge_default?: boolean
          show_signature?: boolean
          show_upi_qr?: boolean
          signature_url?: string
          trade_name?: string
          updated_at?: string
          upi_id?: string
          website?: string
        }
        Update: {
          address_line2?: string
          authorised_signatory_name?: string
          bank_account_holder?: string
          bank_account_no?: string
          bank_branch?: string
          bank_ifsc?: string
          bank_name?: string
          bank_swift?: string
          brand_color?: string
          cin?: string
          city?: string
          copy_labels?: NonNullable<Json>
          country?: string
          created_at?: string
          declaration?: string
          default_place_of_supply?: string
          due_date_offset_days?: number
          einvoice_enabled?: boolean
          email?: string
          jurisdiction?: string
          msme_no?: string
          pan?: string
          payment_instructions?: string
          payment_terms_label?: string
          phone?: string
          pincode?: string
          reverse_charge_default?: boolean
          show_signature?: boolean
          show_upi_qr?: boolean
          signature_url?: string
          trade_name?: string
          updated_at?: string
          upi_id?: string
          website?: string
        }
        Relationships: [
          {
            foreignKeyName: "city_invoice_profiles_city_fkey"
            columns: ["city"]
            isOneToOne: true
            referencedRelation: "gst_profiles"
            referencedColumns: ["city"]
          },
        ]
      }
      city_weekend_rate_dates: {
        Row: {
          city: string
          created_at: string
          id: string
          override_date: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          id?: string
          override_date: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          override_date?: string
        }
        Relationships: []
      }
      coach_students: {
        Row: {
          assigned_by: string | null
          coach_id: string
          created_at: string
          id: string
          is_active: boolean
          notes: string | null
          student_profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          coach_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          student_profile_id: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          coach_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          student_profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_students_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "coach_student_contacts"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      coaches: {
        Row: {
          bio: string | null
          city: string
          created_at: string
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          city: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      coaching_categories: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      coaching_drills: {
        Row: {
          active: boolean
          category_id: string | null
          created_at: string
          id: string
          instructions: string | null
          name: string
          objective: string | null
          recommended_reps: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          name: string
          objective?: string | null
          recommended_reps?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          name?: string
          objective?: string | null
          recommended_reps?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coaching_drills_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "coaching_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      coaching_focuses: {
        Row: {
          active: boolean
          category_id: string | null
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_focuses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "coaching_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      coaching_sessions: {
        Row: {
          billing_status: string
          booking_id: string | null
          city: string
          coach_user_id: string
          corporate_account_id: string | null
          corporate_invoice_id: string | null
          created_at: string
          drills: string | null
          id: string
          invoice_id: string | null
          notes: string | null
          onform_links: NonNullable<Json>
          onform_url: string | null
          other_label: string | null
          other_links: NonNullable<Json>
          other_url: string | null
          progress_summary: string | null
          session_date: string
          session_type: string
          sportsbox_links: NonNullable<Json>
          sportsbox_url: string | null
          student_user_id: string
          superspeed_links: NonNullable<Json>
          superspeed_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_status?: string
          booking_id?: string | null
          city: string
          coach_user_id: string
          corporate_account_id?: string | null
          corporate_invoice_id?: string | null
          created_at?: string
          drills?: string | null
          id?: string
          invoice_id?: string | null
          notes?: string | null
          onform_links?: NonNullable<Json>
          onform_url?: string | null
          other_label?: string | null
          other_links?: NonNullable<Json>
          other_url?: string | null
          progress_summary?: string | null
          session_date: string
          session_type?: string
          sportsbox_links?: NonNullable<Json>
          sportsbox_url?: string | null
          student_user_id: string
          superspeed_links?: NonNullable<Json>
          superspeed_url?: string | null
          updated_at?: string
        }
        Update: {
          billing_status?: string
          booking_id?: string | null
          city?: string
          coach_user_id?: string
          corporate_account_id?: string | null
          corporate_invoice_id?: string | null
          created_at?: string
          drills?: string | null
          id?: string
          invoice_id?: string | null
          notes?: string | null
          onform_links?: NonNullable<Json>
          onform_url?: string | null
          other_label?: string | null
          other_links?: NonNullable<Json>
          other_url?: string | null
          progress_summary?: string | null
          session_date?: string
          session_type?: string
          sportsbox_links?: NonNullable<Json>
          sportsbox_url?: string | null
          student_user_id?: string
          superspeed_links?: NonNullable<Json>
          superspeed_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_sessions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coaching_sessions_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coaching_sessions_corporate_invoice_id_fkey"
            columns: ["corporate_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coaching_sessions_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          content: string
          created_at: string
          id: string
          likes_count: number
          post_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          likes_count?: number
          post_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          likes_count?: number
          post_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      consent_log: {
        Row: {
          consent_type: string
          created_at: string
          email: string | null
          granted: boolean
          id: string
          ip_address: string | null
          policy_version: string | null
          request_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          consent_type: string
          created_at?: string
          email?: string | null
          granted: boolean
          id?: string
          ip_address?: string | null
          policy_version?: string | null
          request_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          consent_type?: string
          created_at?: string
          email?: string | null
          granted?: boolean
          id?: string
          ip_address?: string | null
          policy_version?: string | null
          request_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      cookie_consents: {
        Row: {
          analytics: boolean
          created_at: string
          id: string
          ip_address: string | null
          marketing: boolean
          necessary: boolean
          policy_version: string | null
          session_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          analytics?: boolean
          created_at?: string
          id?: string
          ip_address?: string | null
          marketing?: boolean
          necessary?: boolean
          policy_version?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          analytics?: boolean
          created_at?: string
          id?: string
          ip_address?: string | null
          marketing?: boolean
          necessary?: boolean
          policy_version?: string | null
          session_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      corporate_account_members: {
        Row: {
          corporate_account_id: string
          created_at: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corporate_account_id: string
          created_at?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          corporate_account_id?: string
          created_at?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "corporate_account_members_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corporate_account_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "coach_student_contacts"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "corporate_account_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corporate_account_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      corporate_accounts: {
        Row: {
          billing_address: string | null
          billing_cycle_day: number
          billing_email: string | null
          created_at: string
          gstin: string | null
          id: string
          is_active: boolean
          name: string
          nickname: string | null
          notes: string | null
          payment_terms_days: number
          state: string | null
          state_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          billing_cycle_day?: number
          billing_email?: string | null
          created_at?: string
          gstin?: string | null
          id?: string
          is_active?: boolean
          name: string
          nickname?: string | null
          notes?: string | null
          payment_terms_days?: number
          state?: string | null
          state_code?: string | null
          updated_at?: string
        }
        Update: {
          billing_address?: string | null
          billing_cycle_day?: number
          billing_email?: string | null
          created_at?: string
          gstin?: string | null
          id?: string
          is_active?: boolean
          name?: string
          nickname?: string | null
          notes?: string | null
          payment_terms_days?: number
          state?: string | null
          state_code?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          discount_applied: number
          id: string
          order_id: string | null
          session_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string
          discount_applied?: number
          id?: string
          order_id?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Update: {
          coupon_id?: string
          created_at?: string
          discount_applied?: number
          id?: string
          order_id?: string | null
          session_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          city: string | null
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_total_uses: number | null
          max_uses_per_user: number | null
          total_used: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          code: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_total_uses?: number | null
          max_uses_per_user?: number | null
          total_used?: number
          updated_at?: string
        }
        Update: {
          city?: string | null
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_total_uses?: number | null
          max_uses_per_user?: number | null
          total_used?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_refund_requests: {
        Row: {
          amount: number
          city: string
          completed_at: string | null
          completed_by: string | null
          completion_reference: string | null
          created_at: string
          credit_note_id: string | null
          currency: string
          customer_id: string | null
          id: string
          payment_method: string | null
          payment_reference: string | null
          source_id: string
          source_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          city: string
          completed_at?: string | null
          completed_by?: string | null
          completion_reference?: string | null
          created_at?: string
          credit_note_id?: string | null
          currency: string
          customer_id?: string | null
          id?: string
          payment_method?: string | null
          payment_reference?: string | null
          source_id: string
          source_type: string
          status?: string
        }
        Update: {
          amount?: number
          city?: string
          completed_at?: string | null
          completed_by?: string | null
          completion_reference?: string | null
          created_at?: string
          credit_note_id?: string | null
          currency?: string
          customer_id?: string | null
          id?: string
          payment_method?: string | null
          payment_reference?: string | null
          source_id?: string
          source_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_refund_requests_credit_note_id_fkey"
            columns: ["credit_note_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      deletion_requests: {
        Row: {
          email: string | null
          error: string | null
          id: string
          processed_at: string | null
          reason: string | null
          requested_at: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          error?: string | null
          id?: string
          processed_at?: string | null
          reason?: string | null
          requested_at?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          email?: string | null
          error?: string | null
          id?: string
          processed_at?: string | null
          reason?: string | null
          requested_at?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      dsar_requests: {
        Row: {
          completed_at: string | null
          error: string | null
          file_size_bytes: number | null
          id: string
          requested_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          error?: string | null
          file_size_bytes?: number | null
          id?: string
          requested_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          error?: string | null
          file_size_bytes?: number | null
          id?: string
          requested_at?: string
          user_id?: string
        }
        Relationships: []
      }
      earn_methods: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          method: string
          points_label: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          method: string
          points_label: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          method?: string
          points_label?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      email_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          idempotency_key: string | null
          metadata: Json | null
          recipient_email: string
          resend_id: string | null
          status: string
          subject: string
          template: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json | null
          recipient_email: string
          resend_id?: string | null
          status?: string
          subject: string
          template: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json | null
          recipient_email?: string
          resend_id?: string | null
          status?: string
          subject?: string
          template?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_preferences: {
        Row: {
          booking_cancelled: boolean
          booking_confirmed: boolean
          booking_rescheduled: boolean
          created_at: string
          id: string
          league_updates: boolean
          points_earned: boolean
          points_redeemed: boolean
          updated_at: string
          user_id: string
          whatsapp_consent_at: string | null
          whatsapp_consent_phone: string | null
          whatsapp_notifications: boolean
        }
        ComputedFields: never
        Insert: {
          booking_cancelled?: boolean
          booking_confirmed?: boolean
          booking_rescheduled?: boolean
          created_at?: string
          id?: string
          league_updates?: boolean
          points_earned?: boolean
          points_redeemed?: boolean
          updated_at?: string
          user_id: string
          whatsapp_consent_at?: string | null
          whatsapp_consent_phone?: string | null
          whatsapp_notifications?: boolean
        }
        Update: {
          booking_cancelled?: boolean
          booking_confirmed?: boolean
          booking_rescheduled?: boolean
          created_at?: string
          id?: string
          league_updates?: boolean
          points_earned?: boolean
          points_redeemed?: boolean
          updated_at?: string
          user_id?: string
          whatsapp_consent_at?: string | null
          whatsapp_consent_phone?: string | null
          whatsapp_notifications?: boolean
        }
        Relationships: []
      }
      events: {
        Row: {
          created_at: string
          date: string
          description: string | null
          id: string
          is_active: boolean | null
          location: string | null
          price: string | null
          prize: string | null
          spots_taken: number | null
          spots_total: number | null
          time_end: string | null
          time_start: string | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          location?: string | null
          price?: string | null
          prize?: string | null
          spots_taken?: number | null
          spots_total?: number | null
          time_end?: string | null
          time_start?: string | null
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          location?: string | null
          price?: string | null
          prize?: string | null
          spots_taken?: number | null
          spots_total?: number | null
          time_end?: string | null
          time_start?: string | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      expense_line_items: {
        Row: {
          cgst_amount: number
          created_at: string
          expense_id: string
          gst_rate: number
          hsn_code: string | null
          id: string
          igst_amount: number
          item_name: string
          line_total: number
          product_id: string | null
          quantity: number
          sac_code: string | null
          sgst_amount: number
          sort_order: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cgst_amount?: number
          created_at?: string
          expense_id: string
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          igst_amount?: number
          item_name: string
          line_total?: number
          product_id?: string | null
          quantity?: number
          sac_code?: string | null
          sgst_amount?: number
          sort_order?: number
          unit_price?: number
        }
        Update: {
          cgst_amount?: number
          created_at?: string
          expense_id?: string
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          igst_amount?: number
          item_name?: string
          line_total?: number
          product_id?: string | null
          quantity?: number
          sac_code?: string | null
          sgst_amount?: number
          sort_order?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_line_items_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          bill_url: string | null
          category_id: string | null
          cgst_total: number
          city: string
          created_at: string
          created_by: string | null
          expense_date: string
          id: string
          igst_total: number
          is_settled: boolean
          notes: string | null
          payment_method: string | null
          payment_reference: string | null
          settled_amount: number
          sgst_total: number
          subtotal: number
          total: number
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          bill_url?: string | null
          category_id?: string | null
          cgst_total?: number
          city: string
          created_at?: string
          created_by?: string | null
          expense_date?: string
          id?: string
          igst_total?: number
          is_settled?: boolean
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          settled_amount?: number
          sgst_total?: number
          subtotal?: number
          total?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          bill_url?: string | null
          category_id?: string | null
          cgst_total?: number
          city?: string
          created_at?: string
          created_by?: string | null
          expense_date?: string
          id?: string
          igst_total?: number
          is_settled?: boolean
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          settled_amount?: number
          sgst_total?: number
          subtotal?: number
          total?: number
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_years: {
        Row: {
          city: string | null
          created_at: string
          end_date: string
          id: string
          is_active: boolean
          label: string
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          end_date: string
          id?: string
          is_active?: boolean
          label: string
          start_date: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          end_date?: string
          id?: string
          is_active?: boolean
          label?: string
          start_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      focus_drills: {
        Row: {
          created_at: string
          drill_id: string
          focus_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drill_id: string
          focus_id: string
        }
        Update: {
          created_at?: string
          drill_id?: string
          focus_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_drills_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "coaching_drills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "focus_drills_focus_id_fkey"
            columns: ["focus_id"]
            isOneToOne: false
            referencedRelation: "coaching_focuses"
            referencedColumns: ["id"]
          },
        ]
      }
      gifted_rewards: {
        Row: {
          created_at: string
          gift_type: string
          gifted_by: string | null
          id: string
          notes: string | null
          redeemed_at: string | null
          reward_description: string | null
          reward_name: string
          status: string
          trigger_event: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gift_type?: string
          gifted_by?: string | null
          id?: string
          notes?: string | null
          redeemed_at?: string | null
          reward_description?: string | null
          reward_name: string
          status?: string
          trigger_event?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          gift_type?: string
          gifted_by?: string | null
          id?: string
          notes?: string | null
          redeemed_at?: string | null
          reward_description?: string | null
          reward_name?: string
          status?: string
          trigger_event?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      grievance_tickets: {
        Row: {
          body: string
          category: string
          created_at: string
          due_at: string | null
          email: string
          id: string
          name: string | null
          phone: string | null
          resolved_at: string | null
          responded_by: string | null
          response: string | null
          status: string
          subject: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          category: string
          created_at?: string
          due_at?: string | null
          email: string
          id?: string
          name?: string | null
          phone?: string | null
          resolved_at?: string | null
          responded_by?: string | null
          response?: string | null
          status?: string
          subject: string
          user_id?: string | null
        }
        Update: {
          body?: string
          category?: string
          created_at?: string
          due_at?: string | null
          email?: string
          id?: string
          name?: string | null
          phone?: string | null
          resolved_at?: string | null
          responded_by?: string | null
          response?: string | null
          status?: string
          subject?: string
          user_id?: string | null
        }
        Relationships: []
      }
      gst_profiles: {
        Row: {
          address: string
          city: string
          created_at: string
          default_sac_code: string | null
          default_service_gst_rate: number
          gstin: string
          id: string
          invoice_prefix: string
          invoice_start_number: number
          is_gst_registered: boolean
          legal_name: string
          non_gst_from: string | null
          state: string
          state_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          city: string
          created_at?: string
          default_sac_code?: string | null
          default_service_gst_rate?: number
          gstin?: string
          id?: string
          invoice_prefix?: string
          invoice_start_number?: number
          is_gst_registered?: boolean
          legal_name?: string
          non_gst_from?: string | null
          state?: string
          state_code?: string
          updated_at?: string
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          default_sac_code?: string | null
          default_service_gst_rate?: number
          gstin?: string
          id?: string
          invoice_prefix?: string
          invoice_start_number?: number
          is_gst_registered?: boolean
          legal_name?: string
          non_gst_from?: string | null
          state?: string
          state_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      gstr1_filing_periods: {
        Row: {
          city: string
          confirmed_by: string | null
          filing_date: string | null
          filing_reference: string | null
          report_month: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city: string
          confirmed_by?: string | null
          filing_date?: string | null
          filing_reference?: string | null
          report_month: string
          status?: string
          updated_at?: string
        }
        Update: {
          city?: string
          confirmed_by?: string | null
          filing_date?: string | null
          filing_reference?: string | null
          report_month?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      hour_packages: {
        Row: {
          created_at: string
          currency: string
          hours: number
          id: string
          is_active: boolean
          label: string
          membership_validity_months: number | null
          price: number
          service_product_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          hours: number
          id?: string
          is_active?: boolean
          label?: string
          membership_validity_months?: number | null
          price?: number
          service_product_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          hours?: number
          id?: string
          is_active?: boolean
          label?: string
          membership_validity_months?: number | null
          price?: number
          service_product_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hour_packages_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hour_packages_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      hours_transactions: {
        Row: {
          booking_id: string | null
          booking_linked_at: string | null
          booking_linked_by: string | null
          created_at: string
          created_by: string | null
          hours: number
          id: string
          note: string | null
          reason: string | null
          service_date: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          booking_linked_at?: string | null
          booking_linked_by?: string | null
          created_at?: string
          created_by?: string | null
          hours: number
          id?: string
          note?: string | null
          reason?: string | null
          service_date?: string | null
          type: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          booking_linked_at?: string | null
          booking_linked_by?: string | null
          created_at?: string
          created_by?: string | null
          hours?: number
          id?: string
          note?: string | null
          reason?: string | null
          service_date?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hours_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_line_items: {
        Row: {
          cgst_amount: number
          created_at: string
          gst_rate: number
          hsn_code: string | null
          id: string
          igst_amount: number
          invoice_id: string
          item_name: string
          item_type: string
          line_total: number
          product_id: string | null
          quantity: number
          sac_code: string | null
          sgst_amount: number
          sort_order: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cgst_amount?: number
          created_at?: string
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          igst_amount?: number
          invoice_id: string
          item_name: string
          item_type?: string
          line_total?: number
          product_id?: string | null
          quantity?: number
          sac_code?: string | null
          sgst_amount?: number
          sort_order?: number
          unit_price?: number
        }
        Update: {
          cgst_amount?: number
          created_at?: string
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          igst_amount?: number
          invoice_id?: string
          item_name?: string
          item_type?: string
          line_total?: number
          product_id?: string | null
          quantity?: number
          sac_code?: string | null
          sgst_amount?: number
          sort_order?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_line_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_sequences: {
        Row: {
          created_at: string
          doc_type: string
          financial_year_id: string
          gstin: string
          id: string
          last_number: number
          prefix: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_type?: string
          financial_year_id: string
          gstin: string
          id?: string
          last_number?: number
          prefix?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          doc_type?: string
          financial_year_id?: string
          gstin?: string
          id?: string
          last_number?: number
          prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_sequences_financial_year_id_fkey"
            columns: ["financial_year_id"]
            isOneToOne: false
            referencedRelation: "financial_years"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_settings: {
        Row: {
          city: string | null
          created_at: string
          footer_note: string
          id: string
          logo_url: string
          template: string
          terms: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          footer_note?: string
          id?: string
          logo_url?: string
          template?: string
          terms?: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          footer_note?: string
          id?: string
          logo_url?: string
          template?: string
          terms?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoice_tax_corrections: {
        Row: {
          before_document: NonNullable<Json>
          before_lines: NonNullable<Json>
          city: string
          created_at: string
          invoice_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          before_document: NonNullable<Json>
          before_lines: NonNullable<Json>
          city: string
          created_at?: string
          invoice_id: string
          reason: string
        }
        Update: {
          before_document?: NonNullable<Json>
          before_lines?: NonNullable<Json>
          city?: string
          created_at?: string
          invoice_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_tax_corrections_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: true
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          business_address: string | null
          business_gstin: string
          business_name: string
          business_state: string | null
          business_state_code: string | null
          cgst_total: number
          city: string | null
          created_at: string
          credit_note_disposition: string | null
          credit_note_for: string | null
          customer_email: string | null
          customer_gstin: string | null
          customer_name: string | null
          customer_phone: string | null
          customer_state: string | null
          customer_state_code: string | null
          customer_user_id: string | null
          discount_amount: number
          discount_type: string | null
          discount_value: number
          due_date: string | null
          financial_year_id: string | null
          id: string
          igst_total: number
          invoice_category: string
          invoice_date: string
          invoice_number: string
          invoice_type: string
          notes: string | null
          payment_method: string | null
          payment_reference: string | null
          payment_status: string
          revenue_transaction_id: string | null
          sgst_total: number
          status: string
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          business_address?: string | null
          business_gstin: string
          business_name: string
          business_state?: string | null
          business_state_code?: string | null
          cgst_total?: number
          city?: string | null
          created_at?: string
          credit_note_disposition?: string | null
          credit_note_for?: string | null
          customer_email?: string | null
          customer_gstin?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_state?: string | null
          customer_state_code?: string | null
          customer_user_id?: string | null
          discount_amount?: number
          discount_type?: string | null
          discount_value?: number
          due_date?: string | null
          financial_year_id?: string | null
          id?: string
          igst_total?: number
          invoice_category?: string
          invoice_date?: string
          invoice_number: string
          invoice_type?: string
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          revenue_transaction_id?: string | null
          sgst_total?: number
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          business_address?: string | null
          business_gstin?: string
          business_name?: string
          business_state?: string | null
          business_state_code?: string | null
          cgst_total?: number
          city?: string | null
          created_at?: string
          credit_note_disposition?: string | null
          credit_note_for?: string | null
          customer_email?: string | null
          customer_gstin?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          customer_state?: string | null
          customer_state_code?: string | null
          customer_user_id?: string | null
          discount_amount?: number
          discount_type?: string | null
          discount_value?: number
          due_date?: string | null
          financial_year_id?: string | null
          id?: string
          igst_total?: number
          invoice_category?: string
          invoice_date?: string
          invoice_number?: string
          invoice_type?: string
          notes?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          payment_status?: string
          revenue_transaction_id?: string | null
          sgst_total?: number
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_credit_note_for_fkey"
            columns: ["credit_note_for"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_financial_year_id_fkey"
            columns: ["financial_year_id"]
            isOneToOne: false
            referencedRelation: "financial_years"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      league_audit_log: {
        Row: {
          action: string
          actor_id: string
          actor_role: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          league_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          actor_role: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          league_id?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_role?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          league_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_audit_log_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_audit_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_awards: {
        Row: {
          award_type: string
          created_at: string
          created_by: string
          detail: string | null
          id: string
          is_manual: boolean
          league_id: string
          name: string
          tenant_id: string
          updated_at: string
          value: number | null
          winner_player_id: string | null
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          award_type: string
          created_at?: string
          created_by: string
          detail?: string | null
          id?: string
          is_manual?: boolean
          league_id: string
          name: string
          tenant_id: string
          updated_at?: string
          value?: number | null
          winner_player_id?: string | null
          winner_team_id?: string | null
        }
        Update: {
          award_type?: string
          created_at?: string
          created_by?: string
          detail?: string | null
          id?: string
          is_manual?: boolean
          league_id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
          value?: number | null
          winner_player_id?: string | null
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_awards_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_awards_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_awards_winner_player_id_fkey"
            columns: ["winner_player_id"]
            isOneToOne: false
            referencedRelation: "league_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_awards_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_bay_blocks: {
        Row: {
          bay_id: string
          blocked_by: string
          blocked_from: string
          blocked_to: string
          created_at: string
          id: string
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          blocked_by: string
          blocked_from: string
          blocked_to: string
          created_at?: string
          id?: string
          reason?: string | null
          tenant_id: string
        }
        Update: {
          bay_id?: string
          blocked_by?: string
          blocked_from?: string
          blocked_to?: string
          created_at?: string
          id?: string
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_bay_blocks_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_blocks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_bay_bookings: {
        Row: {
          bay_id: string
          booked_by: string
          booking_method: string
          created_at: string
          duration_minutes: number
          id: string
          league_id: string
          max_players: number
          notes: string | null
          players: string[]
          scheduled_at: string
          scheduled_end: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          booked_by: string
          booking_method?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          league_id: string
          max_players?: number
          notes?: string | null
          players?: string[]
          scheduled_at: string
          scheduled_end: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bay_id?: string
          booked_by?: string
          booking_method?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          league_id?: string
          max_players?: number
          notes?: string | null
          players?: string[]
          scheduled_at?: string
          scheduled_end?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_bay_bookings_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_bookings_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_bookings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_bay_mappings: {
        Row: {
          bay_id: string
          created_at: string
          created_by: string
          id: string
          league_id: string
          league_location_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          bay_id: string
          created_at?: string
          created_by: string
          id?: string
          league_id: string
          league_location_id: string
          tenant_id: string
        }
        Update: {
          bay_id?: string
          created_at?: string
          created_by?: string
          id?: string
          league_id?: string
          league_location_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_bay_mappings_bay_id_fkey"
            columns: ["bay_id"]
            isOneToOne: false
            referencedRelation: "bays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_mappings_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_mappings_league_location_id_fkey"
            columns: ["league_location_id"]
            isOneToOne: false
            referencedRelation: "league_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_bay_mappings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_branding: {
        Row: {
          created_at: string
          id: string
          league_id: string
          logo_url: string | null
          placement_slots: NonNullable<Json>
          sponsor_logo_url: string | null
          sponsor_name: string | null
          sponsor_url: string | null
          updated_at: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          league_id: string
          logo_url?: string | null
          placement_slots?: NonNullable<Json>
          sponsor_logo_url?: string | null
          sponsor_name?: string | null
          sponsor_url?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          league_id?: string
          logo_url?: string | null
          placement_slots?: NonNullable<Json>
          sponsor_logo_url?: string | null
          sponsor_name?: string | null
          sponsor_url?: string | null
          updated_at?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_branding_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: true
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      league_cities: {
        Row: {
          created_at: string
          created_by: string
          display_order: number
          id: string
          league_id: string
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          display_order?: number
          id?: string
          league_id: string
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_order?: number
          id?: string
          league_id?: string
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_cities_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_cities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_competitions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          league_id: string
          name: string
          points_config: NonNullable<Json>
          round_id: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          league_id: string
          name: string
          points_config?: NonNullable<Json>
          round_id: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          league_id?: string
          name?: string
          points_config?: NonNullable<Json>
          round_id?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_competitions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_competitions_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "league_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_competitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_feed_items: {
        Row: {
          actor_id: string
          created_at: string
          event_type: string
          id: string
          league_id: string
          payload: NonNullable<Json>
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          event_type: string
          id?: string
          league_id: string
          payload?: NonNullable<Json>
          tenant_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          event_type?: string
          id?: string
          league_id?: string
          payload?: NonNullable<Json>
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_feed_items_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_feed_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_feed_reactions: {
        Row: {
          created_at: string
          emoji: string
          feed_item_id: string
          id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji?: string
          feed_item_id: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          feed_item_id?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_feed_reactions_feed_item_id_fkey"
            columns: ["feed_item_id"]
            isOneToOne: false
            referencedRelation: "league_feed_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_feed_reactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_join_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          league_id: string
          max_uses: number
          revoked_at: string | null
          team_id: string | null
          use_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          league_id: string
          max_uses?: number
          revoked_at?: string | null
          team_id?: string | null
          use_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          league_id?: string
          max_uses?: number
          revoked_at?: string | null
          team_id?: string | null
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_join_codes_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_join_codes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_locations: {
        Row: {
          created_at: string
          created_by: string
          display_order: number
          id: string
          league_city_id: string
          league_id: string
          name: string
          software: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          display_order?: number
          id?: string
          league_city_id: string
          league_id: string
          name: string
          software: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_order?: number
          id?: string
          league_city_id?: string
          league_id?: string
          name?: string
          software?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_locations_league_city_id_fkey"
            columns: ["league_city_id"]
            isOneToOne: false
            referencedRelation: "league_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_locations_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_par_sets: {
        Row: {
          course_name: string
          created_at: string
          created_by: string
          id: string
          league_id: string
          name: string
          par_per_hole: number[]
          software: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_name: string
          created_at?: string
          created_by: string
          id?: string
          league_id: string
          name: string
          par_per_hole?: number[]
          software?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          course_name?: string
          created_at?: string
          created_by?: string
          id?: string
          league_id?: string
          name?: string
          par_per_hole?: number[]
          software?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_par_sets_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_par_sets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_players: {
        Row: {
          display_name: string | null
          email: string | null
          id: string
          joined_at: string
          joined_via_code_id: string | null
          league_city_id: string | null
          league_id: string
          league_location_id: string | null
          phone: string | null
          team_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          display_name?: string | null
          email?: string | null
          id?: string
          joined_at?: string
          joined_via_code_id?: string | null
          league_city_id?: string | null
          league_id: string
          league_location_id?: string | null
          phone?: string | null
          team_id?: string | null
          user_id?: string | null
        }
        Update: {
          display_name?: string | null
          email?: string | null
          id?: string
          joined_at?: string
          joined_via_code_id?: string | null
          league_city_id?: string | null
          league_id?: string
          league_location_id?: string | null
          phone?: string | null
          team_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_players_joined_via_code_id_fkey"
            columns: ["joined_via_code_id"]
            isOneToOne: false
            referencedRelation: "league_join_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_players_league_city_id_fkey"
            columns: ["league_city_id"]
            isOneToOne: false
            referencedRelation: "league_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_players_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_players_league_location_id_fkey"
            columns: ["league_location_id"]
            isOneToOne: false
            referencedRelation: "league_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_roles: {
        Row: {
          created_at: string
          id: string
          league_id: string | null
          role: Database["public"]["Enums"]["league_role_type"]
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          league_id?: string | null
          role: Database["public"]["Enums"]["league_role_type"]
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          league_id?: string | null
          role?: Database["public"]["Enums"]["league_role_type"]
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_roles_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_round_hidden_holes: {
        Row: {
          created_at: string
          hidden_holes: number[]
          id: string
          league_id: string
          revealed_at: string | null
          round_number: number
          selected_by: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hidden_holes: number[]
          id?: string
          league_id: string
          revealed_at?: string | null
          round_number: number
          selected_by: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          hidden_holes?: number[]
          id?: string
          league_id?: string
          revealed_at?: string | null
          round_number?: number
          selected_by?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_round_hidden_holes_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_round_hidden_holes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_rounds: {
        Row: {
          course_name: string | null
          created_at: string
          description: string | null
          end_date: string
          id: string
          league_id: string
          name: string
          par_per_hole: number[]
          round_number: number
          start_date: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_name?: string | null
          created_at?: string
          description?: string | null
          end_date: string
          id?: string
          league_id: string
          name: string
          par_per_hole?: number[]
          round_number: number
          start_date: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          course_name?: string | null
          created_at?: string
          description?: string | null
          end_date?: string
          id?: string
          league_id?: string
          name?: string
          par_per_hole?: number[]
          round_number?: number
          start_date?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_rounds_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_rounds_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_scores: {
        Row: {
          confirmed_at: string | null
          created_at: string
          hole_scores: NonNullable<Json>
          id: string
          league_id: string
          method: Database["public"]["Enums"]["score_entry_method"]
          photo_url: string | null
          player_id: string
          round_number: number
          submitted_by: string
          tenant_id: string
          total_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          hole_scores?: NonNullable<Json>
          id?: string
          league_id: string
          method?: Database["public"]["Enums"]["score_entry_method"]
          photo_url?: string | null
          player_id: string
          round_number?: number
          submitted_by: string
          tenant_id: string
          total_score?: number | null
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          hole_scores?: NonNullable<Json>
          id?: string
          league_id?: string
          method?: Database["public"]["Enums"]["score_entry_method"]
          photo_url?: string | null
          player_id?: string
          round_number?: number
          submitted_by?: string
          tenant_id?: string
          total_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_scores_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_scores_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_season_snapshots: {
        Row: {
          completed_at: string
          completed_by: string
          created_at: string
          gross_standings: NonNullable<Json>
          id: string
          league_id: string
          net_standings: NonNullable<Json>
          stats: NonNullable<Json>
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_by: string
          created_at?: string
          gross_standings?: NonNullable<Json>
          id?: string
          league_id: string
          net_standings?: NonNullable<Json>
          stats?: NonNullable<Json>
          tenant_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string
          completed_by?: string
          created_at?: string
          gross_standings?: NonNullable<Json>
          id?: string
          league_id?: string
          net_standings?: NonNullable<Json>
          stats?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_season_snapshots_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: true
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_season_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      league_team_members: {
        Row: {
          assigned_at: string
          assigned_by: string
          id: string
          player_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by: string
          id?: string
          player_id: string
          team_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          id?: string
          player_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_team_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "league_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_teams: {
        Row: {
          created_at: string
          created_by: string
          id: string
          league_city_id: string | null
          league_id: string
          league_location_id: string | null
          max_roster_size: number
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          league_city_id?: string | null
          league_id: string
          league_location_id?: string | null
          max_roster_size?: number
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          league_city_id?: string | null
          league_id?: string
          league_location_id?: string | null
          max_roster_size?: number
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_teams_league_city_id_fkey"
            columns: ["league_city_id"]
            isOneToOne: false
            referencedRelation: "league_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_league_location_id_fkey"
            columns: ["league_location_id"]
            isOneToOne: false
            referencedRelation: "league_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leagues: {
        Row: {
          allowed_team_sizes: number[]
          created_at: string
          created_by: string
          currency: string
          fairness_factor_pct: number
          format: Database["public"]["Enums"]["league_format"]
          gst_mode: string
          gst_rate: number
          id: string
          landing_note: string | null
          leaderboard_visibility: string
          name: string
          payment_city: string | null
          peoria_adjustment_pct: number
          peoria_max_cap: number
          peoria_multiplier: number
          price_per_person: number
          sac_code: string
          score_entry_method: Database["public"]["Enums"]["score_entry_method"]
          scoring_holes: number
          season_end: string | null
          season_start: string | null
          service_product_id: string | null
          show_on_landing: boolean
          stableford_enabled: boolean
          status: Database["public"]["Enums"]["league_status"]
          team_aggregation_method: string
          tenant_id: string
          updated_at: string
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_team_sizes?: number[]
          created_at?: string
          created_by: string
          currency?: string
          fairness_factor_pct?: number
          format?: Database["public"]["Enums"]["league_format"]
          gst_mode?: string
          gst_rate?: number
          id?: string
          landing_note?: string | null
          leaderboard_visibility?: string
          name: string
          payment_city?: string | null
          peoria_adjustment_pct?: number
          peoria_max_cap?: number
          peoria_multiplier?: number
          price_per_person?: number
          sac_code?: string
          score_entry_method?: Database["public"]["Enums"]["score_entry_method"]
          scoring_holes?: number
          season_end?: string | null
          season_start?: string | null
          service_product_id?: string | null
          show_on_landing?: boolean
          stableford_enabled?: boolean
          status?: Database["public"]["Enums"]["league_status"]
          team_aggregation_method?: string
          tenant_id: string
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          allowed_team_sizes?: number[]
          created_at?: string
          created_by?: string
          currency?: string
          fairness_factor_pct?: number
          format?: Database["public"]["Enums"]["league_format"]
          gst_mode?: string
          gst_rate?: number
          id?: string
          landing_note?: string | null
          leaderboard_visibility?: string
          name?: string
          payment_city?: string | null
          peoria_adjustment_pct?: number
          peoria_max_cap?: number
          peoria_multiplier?: number
          price_per_person?: number
          sac_code?: string
          score_entry_method?: Database["public"]["Enums"]["score_entry_method"]
          scoring_holes?: number
          season_end?: string | null
          season_start?: string | null
          service_product_id?: string | null
          show_on_landing?: boolean
          stableford_enabled?: boolean
          status?: Database["public"]["Enums"]["league_status"]
          team_aggregation_method?: string
          tenant_id?: string
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leagues_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_service_product_id_fkey"
            columns: ["service_product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      leagues_only_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      legacy_league_team_invites: {
        Row: {
          claimed_at: string | null
          claimed_user_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invite_token: string
          invited_by: string
          league_id: string
          status: string
          team_registration_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invite_token?: string
          invited_by: string
          league_id: string
          status?: string
          team_registration_id: string
        }
        Update: {
          claimed_at?: string | null
          claimed_user_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invite_token?: string
          invited_by?: string
          league_id?: string
          status?: string
          team_registration_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "legacy_league_team_invites_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_invites_team_registration_id_fkey"
            columns: ["team_registration_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["registration_id"]
          },
          {
            foreignKeyName: "legacy_league_team_invites_team_registration_id_fkey"
            columns: ["team_registration_id"]
            isOneToOne: false
            referencedRelation: "legacy_league_team_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_league_team_members: {
        Row: {
          added_by_admin_user_id: string | null
          display_name: string | null
          email: string | null
          id: string
          joined_at: string
          joined_via: string
          league_id: string
          league_player_id: string | null
          phone: string | null
          role: string
          team_registration_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_by_admin_user_id?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          joined_at?: string
          joined_via?: string
          league_id: string
          league_player_id?: string | null
          phone?: string | null
          role?: string
          team_registration_id: string
          user_id?: string | null
        }
        Update: {
          added_by_admin_user_id?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          joined_at?: string
          joined_via?: string
          league_id?: string
          league_player_id?: string | null
          phone?: string | null
          role?: string
          team_registration_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legacy_league_team_members_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_members_team_registration_id_fkey"
            columns: ["team_registration_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["registration_id"]
          },
          {
            foreignKeyName: "legacy_league_team_members_team_registration_id_fkey"
            columns: ["team_registration_id"]
            isOneToOne: false
            referencedRelation: "legacy_league_team_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_league_team_registrations: {
        Row: {
          captain_user_id: string
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          created_by_admin: boolean
          created_by_admin_user_id: string | null
          currency: string
          discount_amount: number
          gst_amount: number | null
          gst_mode: string | null
          gst_rate: number | null
          id: string
          join_token: string
          league_city_id: string
          league_id: string
          league_location_id: string
          league_team_id: string | null
          original_amount: number | null
          payment_status: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          sac_code: string | null
          taxable_amount: number | null
          team_name: string
          team_size: number
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          captain_user_id: string
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          created_by_admin?: boolean
          created_by_admin_user_id?: string | null
          currency?: string
          discount_amount?: number
          gst_amount?: number | null
          gst_mode?: string | null
          gst_rate?: number | null
          id?: string
          join_token?: string
          league_city_id: string
          league_id: string
          league_location_id: string
          league_team_id?: string | null
          original_amount?: number | null
          payment_status?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          sac_code?: string | null
          taxable_amount?: number | null
          team_name: string
          team_size: number
          total_amount: number
          updated_at?: string
        }
        Update: {
          captain_user_id?: string
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          created_by_admin?: boolean
          created_by_admin_user_id?: string | null
          currency?: string
          discount_amount?: number
          gst_amount?: number | null
          gst_mode?: string | null
          gst_rate?: number | null
          id?: string
          join_token?: string
          league_city_id?: string
          league_id?: string
          league_location_id?: string
          league_team_id?: string | null
          original_amount?: number | null
          payment_status?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          sac_code?: string | null
          taxable_amount?: number | null
          team_name?: string
          team_size?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "legacy_league_team_registrations_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_registrations_league_city_id_fkey"
            columns: ["league_city_id"]
            isOneToOne: false
            referencedRelation: "league_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_registrations_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_registrations_league_location_id_fkey"
            columns: ["league_location_id"]
            isOneToOne: false
            referencedRelation: "league_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_league_team_registrations_league_team_id_fkey"
            columns: ["league_team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_bonuses: {
        Row: {
          bonus_type: string
          bonus_value: number
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          trigger_conditions: NonNullable<Json>
          trigger_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bonus_type?: string
          bonus_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          trigger_conditions?: NonNullable<Json>
          trigger_type: string
          updated_at?: string
        }
        Update: {
          bonus_type?: string
          bonus_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          trigger_conditions?: NonNullable<Json>
          trigger_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_config: {
        Row: {
          description: string | null
          id: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      loyalty_earning_rules: {
        Row: {
          base_rate: number
          conditions: NonNullable<Json>
          created_at: string
          event_type: string
          id: string
          is_active: boolean
          label: string
          rate_unit: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_rate?: number
          conditions?: NonNullable<Json>
          created_at?: string
          event_type: string
          id?: string
          is_active?: boolean
          label: string
          rate_unit?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          base_rate?: number
          conditions?: NonNullable<Json>
          created_at?: string
          event_type?: string
          id?: string
          is_active?: boolean
          label?: string
          rate_unit?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_milestones: {
        Row: {
          bonus_points: number
          created_at: string
          id: string
          is_active: boolean
          milestone_type: string
          name: string
          sort_order: number
          threshold_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bonus_points: number
          created_at?: string
          id?: string
          is_active?: boolean
          milestone_type: string
          name: string
          sort_order?: number
          threshold_hours: number
          updated_at?: string
        }
        Update: {
          bonus_points?: number
          created_at?: string
          id?: string
          is_active?: boolean
          milestone_type?: string
          name?: string
          sort_order?: number
          threshold_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_multipliers: {
        Row: {
          condition_type: string
          condition_value: NonNullable<Json>
          created_at: string
          id: string
          is_active: boolean
          is_stackable: boolean
          multiplier: number
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          condition_type: string
          condition_value?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          is_stackable?: boolean
          multiplier?: number
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          condition_type?: string
          condition_value?: NonNullable<Json>
          created_at?: string
          id?: string
          is_active?: boolean
          is_stackable?: boolean
          multiplier?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_user_progress: {
        Row: {
          created_at: string
          hours_logged: number
          id: string
          milestones_achieved: NonNullable<Json>
          period_end: string
          period_start: string
          period_type: string
          updated_at: string
          user_id: string
          visit_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hours_logged?: number
          id?: string
          milestones_achieved?: NonNullable<Json>
          period_end: string
          period_start: string
          period_type: string
          updated_at?: string
          user_id: string
          visit_count?: number
        }
        Update: {
          created_at?: string
          hours_logged?: number
          id?: string
          milestones_achieved?: NonNullable<Json>
          period_end?: string
          period_start?: string
          period_type?: string
          updated_at?: string
          user_id?: string
          visit_count?: number
        }
        Relationships: []
      }
      member_age_consents: {
        Row: {
          created_at: string
          declaration_at: string
          declared_adult: boolean
          email_delivery_status: string | null
          parent_decided_at: string | null
          parent_email: string | null
          parent_expires_at: string | null
          parent_last_sent_at: string | null
          parent_request_id: string | null
          parent_requested_at: string | null
          parent_token_hash: string | null
          privacy_version: string | null
          state: string
          terms_version: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          declaration_at?: string
          declared_adult: boolean
          email_delivery_status?: string | null
          parent_decided_at?: string | null
          parent_email?: string | null
          parent_expires_at?: string | null
          parent_last_sent_at?: string | null
          parent_request_id?: string | null
          parent_requested_at?: string | null
          parent_token_hash?: string | null
          privacy_version?: string | null
          state: string
          terms_version?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          declaration_at?: string
          declared_adult?: boolean
          email_delivery_status?: string | null
          parent_decided_at?: string | null
          parent_email?: string | null
          parent_expires_at?: string | null
          parent_last_sent_at?: string | null
          parent_request_id?: string | null
          parent_requested_at?: string | null
          parent_token_hash?: string | null
          privacy_version?: string | null
          state?: string
          terms_version?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_categories: {
        Row: {
          active: boolean
          created_at: string
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          key: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          key?: string
          name?: string
        }
        Relationships: []
      }
      member_hours: {
        Row: {
          created_at: string
          hours_purchased: number
          hours_used: number
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hours_purchased?: number
          hours_used?: number
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          hours_purchased?: number
          hours_used?: number
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      membership_date_changes: {
        Row: {
          changed_by: string
          city: string
          created_at: string
          id: string
          membership_id: string
          new_ends_on: string
          new_starts_on: string
          new_validity_months: number
          old_ends_on: string
          old_starts_on: string
          old_validity_months: number
          reason: string
        }
        ComputedFields: never
        Insert: {
          changed_by: string
          city: string
          created_at?: string
          id?: string
          membership_id: string
          new_ends_on: string
          new_starts_on: string
          new_validity_months: number
          old_ends_on: string
          old_starts_on: string
          old_validity_months: number
          reason: string
        }
        Update: {
          changed_by?: string
          city?: string
          created_at?: string
          id?: string
          membership_id?: string
          new_ends_on?: string
          new_starts_on?: string
          new_validity_months?: number
          old_ends_on?: string
          old_starts_on?: string
          old_validity_months?: number
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_date_changes_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "admin_membership_tax_terms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_date_changes_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          amount: number
          cancel_note: string | null
          cancelled_by: string | null
          cancelled_on: string | null
          city: string
          created_at: string
          created_by: string | null
          credit_note_id: string | null
          ends_on: string
          gst_amount: number
          hours: number
          hours_closed: number
          hours_closed_at: string | null
          hours_remaining: number
          hours_state: string
          id: string
          invoice_line_item_id: string | null
          label: string
          product_id: string | null
          refund_amount: number | null
          refund_transaction_id: string | null
          revenue_transaction_id: string | null
          sold_on: string
          starts_on: string
          status: string
          taxable_amount: number
          updated_at: string
          user_id: string
          validity_months: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          cancel_note?: string | null
          cancelled_by?: string | null
          cancelled_on?: string | null
          city: string
          created_at?: string
          created_by?: string | null
          credit_note_id?: string | null
          ends_on: string
          gst_amount?: number
          hours?: number
          hours_closed?: number
          hours_closed_at?: string | null
          hours_remaining?: number
          hours_state?: string
          id?: string
          invoice_line_item_id?: string | null
          label: string
          product_id?: string | null
          refund_amount?: number | null
          refund_transaction_id?: string | null
          revenue_transaction_id?: string | null
          sold_on: string
          starts_on: string
          status?: string
          taxable_amount?: number
          updated_at?: string
          user_id: string
          validity_months: number
        }
        Update: {
          amount?: number
          cancel_note?: string | null
          cancelled_by?: string | null
          cancelled_on?: string | null
          city?: string
          created_at?: string
          created_by?: string | null
          credit_note_id?: string | null
          ends_on?: string
          gst_amount?: number
          hours?: number
          hours_closed?: number
          hours_closed_at?: string | null
          hours_remaining?: number
          hours_state?: string
          id?: string
          invoice_line_item_id?: string | null
          label?: string
          product_id?: string | null
          refund_amount?: number | null
          refund_transaction_id?: string | null
          revenue_transaction_id?: string | null
          sold_on?: string
          starts_on?: string
          status?: string
          taxable_amount?: number
          updated_at?: string
          user_id?: string
          validity_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "memberships_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      nominations: {
        Row: {
          created_at: string
          id: string
          nominee_email: string
          nominee_name: string
          nominee_phone: string | null
          notes: string | null
          relationship: string | null
          revoked_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nominee_email: string
          nominee_name: string
          nominee_phone?: string | null
          notes?: string | null
          relationship?: string | null
          revoked_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          nominee_email?: string
          nominee_name?: string
          nominee_phone?: string | null
          notes?: string | null
          relationship?: string | null
          revoked_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_url: string | null
          created_at: string
          id: string
          is_read: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          title: string
          type?: string
          user_id: string
        }
        Update: {
          action_url?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      offline_payment_methods: {
        Row: {
          city: string | null
          created_at: string
          id: string
          is_active: boolean
          label: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          city: string | null
          created_at: string
          id: string
          items: NonNullable<Json>
          note: string | null
          status: string
          total_price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note?: string | null
          status?: string
          total_price?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          note?: string | null
          status?: string
          total_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      page_content: {
        Row: {
          content: string
          id: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          id?: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          content?: string
          id?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          amount_paise: number | null
          city: string | null
          created_at: string
          currency: string | null
          event_type: string
          id: string
          processed: boolean
          raw_payload: Json | null
          razorpay_event_id: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise?: number | null
          city?: string | null
          created_at?: string
          currency?: string | null
          event_type?: string
          id?: string
          processed?: boolean
          raw_payload?: Json | null
          razorpay_event_id: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
        }
        Update: {
          amount_paise?: number | null
          city?: string | null
          created_at?: string
          currency?: string | null
          event_type?: string
          id?: string
          processed?: boolean
          raw_payload?: Json | null
          razorpay_event_id?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
        }
        Relationships: []
      }
      payment_gateways: {
        Row: {
          admins_only_checkout: boolean
          api_key: string | null
          api_secret: string | null
          city: string | null
          config: NonNullable<Json>
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          is_test_mode: boolean
          name: string
          sort_order: number
          tenant_id: string | null
          updated_at: string
          use_for_checkout: boolean
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          admins_only_checkout?: boolean
          api_key?: string | null
          api_secret?: string | null
          city?: string | null
          config?: NonNullable<Json>
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          is_test_mode?: boolean
          name: string
          sort_order?: number
          tenant_id?: string | null
          updated_at?: string
          use_for_checkout?: boolean
          webhook_secret?: string | null
        }
        Update: {
          admins_only_checkout?: boolean
          api_key?: string | null
          api_secret?: string | null
          city?: string | null
          config?: NonNullable<Json>
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          is_test_mode?: boolean
          name?: string
          sort_order?: number
          tenant_id?: string | null
          updated_at?: string
          use_for_checkout?: boolean
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_gateways_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_bookings: {
        Row: {
          amount: number
          bay_id: string | null
          bay_name: string | null
          booking_id: string | null
          city: string
          coupon_code: string | null
          created_at: string
          currency: string
          discount_amount: number
          display_name: string | null
          duration_minutes: number
          end_time: string
          error_message: string | null
          finalized_at: string | null
          id: string
          num_players: number | null
          original_amount: number | null
          payment_gateway: string
          razorpay_order_id: string
          session_type: string | null
          start_time: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bay_id?: string | null
          bay_name?: string | null
          booking_id?: string | null
          city: string
          coupon_code?: string | null
          created_at?: string
          currency: string
          discount_amount?: number
          display_name?: string | null
          duration_minutes: number
          end_time: string
          error_message?: string | null
          finalized_at?: string | null
          id?: string
          num_players?: number | null
          original_amount?: number | null
          payment_gateway?: string
          razorpay_order_id: string
          session_type?: string | null
          start_time: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          bay_id?: string | null
          bay_name?: string | null
          booking_id?: string | null
          city?: string
          coupon_code?: string | null
          created_at?: string
          currency?: string
          discount_amount?: number
          display_name?: string | null
          duration_minutes?: number
          end_time?: string
          error_message?: string | null
          finalized_at?: string | null
          id?: string
          num_players?: number | null
          original_amount?: number | null
          payment_gateway?: string
          razorpay_order_id?: string
          session_type?: string | null
          start_time?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pending_guest_bookings: {
        Row: {
          amount: number
          bay_id: string | null
          bay_name: string | null
          calendar_email: string | null
          city: string
          coupon_code: string | null
          created_at: string
          currency: string
          discount_amount: number
          duration_minutes: number
          end_time: string
          error_message: string | null
          finalized_at: string | null
          guest_email: string
          guest_name: string
          guest_phone: string | null
          id: string
          num_players: number | null
          original_amount: number | null
          payment_gateway: string
          razorpay_order_id: string
          session_type: string | null
          start_time: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bay_id?: string | null
          bay_name?: string | null
          calendar_email?: string | null
          city: string
          coupon_code?: string | null
          created_at?: string
          currency?: string
          discount_amount?: number
          duration_minutes: number
          end_time: string
          error_message?: string | null
          finalized_at?: string | null
          guest_email: string
          guest_name: string
          guest_phone?: string | null
          id?: string
          num_players?: number | null
          original_amount?: number | null
          payment_gateway?: string
          razorpay_order_id: string
          session_type?: string | null
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bay_id?: string | null
          bay_name?: string | null
          calendar_email?: string | null
          city?: string
          coupon_code?: string | null
          created_at?: string
          currency?: string
          discount_amount?: number
          duration_minutes?: number
          end_time?: string
          error_message?: string | null
          finalized_at?: string | null
          guest_email?: string
          guest_name?: string
          guest_phone?: string | null
          id?: string
          num_players?: number | null
          original_amount?: number | null
          payment_gateway?: string
          razorpay_order_id?: string
          session_type?: string | null
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      pending_legacy_league_team_registrations: {
        Row: {
          amount: number
          captain_user_id: string
          city: string
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_amount: number
          error_message: string | null
          gst_amount: number | null
          gst_mode: string | null
          gst_rate: number | null
          id: string
          invite_emails: string[]
          league_city_id: string
          league_id: string
          league_location_id: string
          original_amount: number | null
          razorpay_order_id: string
          registration_id: string | null
          sac_code: string | null
          status: string
          taxable_amount: number | null
          team_name: string
          team_size: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          captain_user_id: string
          city: string
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_amount?: number
          error_message?: string | null
          gst_amount?: number | null
          gst_mode?: string | null
          gst_rate?: number | null
          id?: string
          invite_emails?: string[]
          league_city_id: string
          league_id: string
          league_location_id: string
          original_amount?: number | null
          razorpay_order_id: string
          registration_id?: string | null
          sac_code?: string | null
          status?: string
          taxable_amount?: number | null
          team_name: string
          team_size: number
          updated_at?: string
        }
        Update: {
          amount?: number
          captain_user_id?: string
          city?: string
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_amount?: number
          error_message?: string | null
          gst_amount?: number | null
          gst_mode?: string | null
          gst_rate?: number | null
          id?: string
          invite_emails?: string[]
          league_city_id?: string
          league_id?: string
          league_location_id?: string
          original_amount?: number | null
          razorpay_order_id?: string
          registration_id?: string | null
          sac_code?: string | null
          status?: string
          taxable_amount?: number | null
          team_name?: string
          team_size?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_legacy_league_team_registration_league_location_id_fkey"
            columns: ["league_location_id"]
            isOneToOne: false
            referencedRelation: "league_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_legacy_league_team_registrations_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_legacy_league_team_registrations_league_city_id_fkey"
            columns: ["league_city_id"]
            isOneToOne: false
            referencedRelation: "league_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_legacy_league_team_registrations_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_purchases: {
        Row: {
          city: string
          created_at: string
          currency: string
          error_message: string | null
          hours_transaction_id: string | null
          id: string
          membership_validity_months: number | null
          package_hours: number
          package_label: string
          package_price: number
          payment_gateway: string
          product_snapshot: Json | null
          razorpay_order_id: string
          revenue_transaction_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          currency?: string
          error_message?: string | null
          hours_transaction_id?: string | null
          id?: string
          membership_validity_months?: number | null
          package_hours: number
          package_label?: string
          package_price: number
          payment_gateway?: string
          product_snapshot?: Json | null
          razorpay_order_id: string
          revenue_transaction_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          currency?: string
          error_message?: string | null
          hours_transaction_id?: string | null
          id?: string
          membership_validity_months?: number | null
          package_hours?: number
          package_label?: string
          package_price?: number
          payment_gateway?: string
          product_snapshot?: Json | null
          razorpay_order_id?: string
          revenue_transaction_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      points_transactions: {
        Row: {
          base_points: number | null
          booking_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          event_metadata: Json | null
          event_type: string | null
          id: string
          multipliers_applied: Json | null
          points: number
          reason: string | null
          reward_id: string | null
          rule_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_points?: number | null
          booking_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_metadata?: Json | null
          event_type?: string | null
          id?: string
          multipliers_applied?: Json | null
          points: number
          reason?: string | null
          reward_id?: string | null
          rule_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          base_points?: number | null
          booking_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_metadata?: Json | null
          event_type?: string | null
          id?: string
          multipliers_applied?: Json | null
          points?: number
          reason?: string | null
          reward_id?: string | null
          rule_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "points_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_transactions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "points_transactions_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "loyalty_earning_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      policy_versions: {
        Row: {
          content: string
          id: string
          published_at: string
          published_by: string | null
          slug: string
          summary: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          content: string
          id?: string
          published_at?: string
          published_by?: string | null
          slug: string
          summary?: string | null
          version: string
        }
        Update: {
          content?: string
          id?: string
          published_at?: string
          published_by?: string | null
          slug?: string
          summary?: string | null
          version?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          badge: string | null
          bookable: boolean
          category: string
          city: string | null
          colors: string[] | null
          corporate_account_id: string | null
          cost_price: number
          created_at: string
          description: string | null
          duration_minutes: number | null
          gst_rate: number
          hsn_code: string | null
          id: string
          image_url: string | null
          in_stock: boolean | null
          item_type: string
          legacy_sku: string | null
          member_category_key: string | null
          membership_hours: number | null
          membership_validity_months: number | null
          name: string
          opening_stock: number | null
          price: number
          reorder_level: number | null
          reorder_quantity: number | null
          sac_code: string | null
          sizes: string[] | null
          sku: string | null
          sort_order: number | null
          unit_of_measure: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          bookable?: boolean
          category?: string
          city?: string | null
          colors?: string[] | null
          corporate_account_id?: string | null
          cost_price?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          image_url?: string | null
          in_stock?: boolean | null
          item_type?: string
          legacy_sku?: string | null
          member_category_key?: string | null
          membership_hours?: number | null
          membership_validity_months?: number | null
          name: string
          opening_stock?: number | null
          price?: number
          reorder_level?: number | null
          reorder_quantity?: number | null
          sac_code?: string | null
          sizes?: string[] | null
          sku?: string | null
          sort_order?: number | null
          unit_of_measure?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          badge?: string | null
          bookable?: boolean
          category?: string
          city?: string | null
          colors?: string[] | null
          corporate_account_id?: string | null
          cost_price?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          gst_rate?: number
          hsn_code?: string | null
          id?: string
          image_url?: string | null
          in_stock?: boolean | null
          item_type?: string
          legacy_sku?: string | null
          member_category_key?: string | null
          membership_hours?: number | null
          membership_validity_months?: number | null
          name?: string
          opening_stock?: number | null
          price?: number
          reorder_level?: number | null
          reorder_quantity?: number | null
          sac_code?: string | null
          sizes?: string[] | null
          sku?: string | null
          sort_order?: number | null
          unit_of_measure?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_member_category_key_fkey"
            columns: ["member_category_key"]
            isOneToOne: false
            referencedRelation: "member_categories"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          apple_user_id: string | null
          avatar_url: string | null
          billing_mode: string
          corporate_account_id: string | null
          created_at: string
          date_of_birth: string | null
          display_name: string | null
          email: string | null
          extended_hours_access: boolean
          handicap: number | null
          id: string
          member_since: string | null
          parent_consent_at: string | null
          parent_consent_status: string | null
          parent_consent_token: string | null
          parent_email: string | null
          phone: string | null
          points: number | null
          preferred_city: string | null
          tier: string | null
          total_rounds: number | null
          updated_at: string
          user_id: string | null
          user_type: string
        }
        ComputedFields: never
        Insert: {
          apple_user_id?: string | null
          avatar_url?: string | null
          billing_mode?: string
          corporate_account_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          display_name?: string | null
          email?: string | null
          extended_hours_access?: boolean
          handicap?: number | null
          id?: string
          member_since?: string | null
          parent_consent_at?: string | null
          parent_consent_status?: string | null
          parent_consent_token?: string | null
          parent_email?: string | null
          phone?: string | null
          points?: number | null
          preferred_city?: string | null
          tier?: string | null
          total_rounds?: number | null
          updated_at?: string
          user_id?: string | null
          user_type?: string
        }
        Update: {
          apple_user_id?: string | null
          avatar_url?: string | null
          billing_mode?: string
          corporate_account_id?: string | null
          created_at?: string
          date_of_birth?: string | null
          display_name?: string | null
          email?: string | null
          extended_hours_access?: boolean
          handicap?: number | null
          id?: string
          member_since?: string | null
          parent_consent_at?: string | null
          parent_consent_status?: string | null
          parent_consent_token?: string | null
          parent_email?: string | null
          phone?: string | null
          points?: number | null
          preferred_city?: string | null
          tier?: string | null
          total_rounds?: number | null
          updated_at?: string
          user_id?: string | null
          user_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      qc_entries: {
        Row: {
          amount: number
          competition_id: string
          created_at: string
          currency: string
          guest_claim_hash: string | null
          id: string
          owner_id: string | null
          phone: string
          player_id: string | null
          player_name: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          refund_id: string | null
          refunded_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          competition_id: string
          created_at?: string
          currency?: string
          guest_claim_hash?: string | null
          id?: string
          owner_id?: string | null
          phone: string
          player_id?: string | null
          player_name: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          refund_id?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          competition_id?: string
          created_at?: string
          currency?: string
          guest_claim_hash?: string | null
          id?: string
          owner_id?: string | null
          phone?: string
          player_id?: string | null
          player_name?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          refund_id?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qc_entries_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "quick_competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qc_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "quick_competition_players"
            referencedColumns: ["id"]
          },
        ]
      }
      qc_only_admins: {
        Row: {
          created_at: string
          disabled: boolean
          role: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disabled?: boolean
          role?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          disabled?: boolean
          role?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qc_only_admins_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_competition_attempts: {
        Row: {
          competition_id: string
          created_at: string
          created_by: string | null
          distance: number
          excluded: boolean
          id: string
          offline: number
          player_id: string
          set_number: number | null
          shot_number: number | null
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string
          created_by?: string | null
          distance: number
          excluded?: boolean
          id?: string
          offline: number
          player_id: string
          set_number?: number | null
          shot_number?: number | null
        }
        Update: {
          competition_id?: string
          created_at?: string
          created_by?: string | null
          distance?: number
          excluded?: boolean
          id?: string
          offline?: number
          player_id?: string
          set_number?: number | null
          shot_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quick_competition_attempts_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "quick_competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_competition_attempts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "quick_competition_players"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_competition_audit: {
        Row: {
          action: string
          actor_id: string | null
          competition_id: string
          created_at: string
          details: Json | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          competition_id: string
          created_at?: string
          details?: Json | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          competition_id?: string
          created_at?: string
          details?: Json | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quick_competition_audit_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "quick_competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_competition_categories: {
        Row: {
          competition_id: string
          created_at: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          competition_id?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "quick_competition_categories_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "quick_competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_competition_players: {
        Row: {
          category_id: string | null
          competition_id: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          competition_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          category_id?: string | null
          competition_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "quick_competition_players_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "quick_competition_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_competition_players_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "quick_competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_competitions: {
        Row: {
          categories_enabled: boolean
          category_winners: Json | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          entry_currency: string
          entry_fee: number | null
          entry_type: string
          format: string
          id: string
          logos_mode: string
          longest_card_url: string | null
          longest_winner_player_id: string | null
          longest_winner_value: number | null
          max_attempts: number
          name: string
          refunds_allowed: boolean
          runners_up: Json | null
          sponsor_enabled: boolean
          sponsor_logo_url: string | null
          status: string
          straightest_card_url: string | null
          straightest_winner_player_id: string | null
          straightest_winner_value: number | null
          tenant_id: string
          uld_location_logo_url: string | null
          uld_logo_url: string | null
          uld_max_offline: number | null
          uld_set_duration_seconds: number
          uld_sets_per_player: number
          uld_shots_per_set: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categories_enabled?: boolean
          category_winners?: Json | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          entry_currency?: string
          entry_fee?: number | null
          entry_type?: string
          format?: string
          id?: string
          logos_mode?: string
          longest_card_url?: string | null
          longest_winner_player_id?: string | null
          longest_winner_value?: number | null
          max_attempts?: number
          name: string
          refunds_allowed?: boolean
          runners_up?: Json | null
          sponsor_enabled?: boolean
          sponsor_logo_url?: string | null
          status?: string
          straightest_card_url?: string | null
          straightest_winner_player_id?: string | null
          straightest_winner_value?: number | null
          tenant_id: string
          uld_location_logo_url?: string | null
          uld_logo_url?: string | null
          uld_max_offline?: number | null
          uld_set_duration_seconds?: number
          uld_sets_per_player?: number
          uld_shots_per_set?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          categories_enabled?: boolean
          category_winners?: Json | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          entry_currency?: string
          entry_fee?: number | null
          entry_type?: string
          format?: string
          id?: string
          logos_mode?: string
          longest_card_url?: string | null
          longest_winner_player_id?: string | null
          longest_winner_value?: number | null
          max_attempts?: number
          name?: string
          refunds_allowed?: boolean
          runners_up?: Json | null
          sponsor_enabled?: boolean
          sponsor_logo_url?: string | null
          status?: string
          straightest_card_url?: string | null
          straightest_winner_player_id?: string | null
          straightest_winner_value?: number | null
          tenant_id?: string
          uld_location_logo_url?: string | null
          uld_logo_url?: string | null
          uld_max_offline?: number | null
          uld_set_duration_seconds?: number
          uld_sets_per_player?: number
          uld_shots_per_set?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quick_competitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_attempts: {
        Row: {
          action: string
          attempted_at: string
          id: string
          identifier: string
        }
        ComputedFields: never
        Insert: {
          action: string
          attempted_at?: string
          id?: string
          identifier: string
        }
        Update: {
          action?: string
          attempted_at?: string
          id?: string
          identifier?: string
        }
        Relationships: []
      }
      recycled_invoice_numbers: {
        Row: {
          created_at: string
          doc_type: string
          financial_year_id: string
          gstin: string
          id: string
          invoice_number_text: string
          number: number
          prefix: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_type?: string
          financial_year_id: string
          gstin: string
          id?: string
          invoice_number_text: string
          number: number
          prefix?: string
        }
        Update: {
          created_at?: string
          doc_type?: string
          financial_year_id?: string
          gstin?: string
          id?: string
          invoice_number_text?: string
          number?: number
          prefix?: string
        }
        Relationships: [
          {
            foreignKeyName: "recycled_invoice_numbers_financial_year_id_fkey"
            columns: ["financial_year_id"]
            isOneToOne: false
            referencedRelation: "financial_years"
            referencedColumns: ["id"]
          },
        ]
      }
      retention_runs: {
        Row: {
          duration_ms: number | null
          error: string | null
          id: string
          rows_anonymised: number
          rows_purged_consent: number
          rows_purged_guests: number
          run_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          duration_ms?: number | null
          error?: string | null
          id?: string
          rows_anonymised?: number
          rows_purged_consent?: number
          rows_purged_guests?: number
          run_at?: string
          status?: string
        }
        Update: {
          duration_ms?: number | null
          error?: string | null
          id?: string
          rows_anonymised?: number
          rows_purged_consent?: number
          rows_purged_guests?: number
          run_at?: string
          status?: string
        }
        Relationships: []
      }
      revenue_transactions: {
        Row: {
          amount: number
          booking_id: string | null
          city: string | null
          created_at: string
          currency: string
          description: string | null
          gateway_name: string | null
          gateway_order_ref: string | null
          gateway_payment_ref: string | null
          guest_email: string | null
          guest_name: string | null
          guest_phone: string | null
          hours_transaction_id: string | null
          id: string
          metadata: Json | null
          original_transaction_id: string | null
          product_id: string | null
          revenue_date: string
          source_ref: string | null
          status: string
          transaction_type: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          booking_id?: string | null
          city?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          gateway_name?: string | null
          gateway_order_ref?: string | null
          gateway_payment_ref?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          hours_transaction_id?: string | null
          id?: string
          metadata?: Json | null
          original_transaction_id?: string | null
          product_id?: string | null
          revenue_date?: string
          source_ref?: string | null
          status?: string
          transaction_type: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          booking_id?: string | null
          city?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          gateway_name?: string | null
          gateway_order_ref?: string | null
          gateway_payment_ref?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          hours_transaction_id?: string | null
          id?: string
          metadata?: Json | null
          original_transaction_id?: string | null
          product_id?: string | null
          revenue_date?: string
          source_ref?: string | null
          status?: string
          transaction_type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "revenue_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_hours_transaction_id_fkey"
            columns: ["hours_transaction_id"]
            isOneToOne: false
            referencedRelation: "hours_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_available: boolean | null
          name: string
          points_cost: number
          redemption_cap_per_day: number | null
          reward_type: string | null
          reward_value: number | null
          sort_order: number | null
          updated_at: string
          usage_gate_percentage: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_available?: boolean | null
          name: string
          points_cost?: number
          redemption_cap_per_day?: number | null
          reward_type?: string | null
          reward_value?: number | null
          sort_order?: number | null
          updated_at?: string
          usage_gate_percentage?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_available?: boolean | null
          name?: string
          points_cost?: number
          redemption_cap_per_day?: number | null
          reward_type?: string | null
          reward_value?: number | null
          sort_order?: number | null
          updated_at?: string
          usage_gate_percentage?: number | null
        }
        Relationships: []
      }
      session_drills: {
        Row: {
          coach_note: string | null
          created_at: string
          drill_id: string | null
          focus_id: string | null
          id: string
          session_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          coach_note?: string | null
          created_at?: string
          drill_id?: string | null
          focus_id?: string | null
          id?: string
          session_id: string
          snapshot?: NonNullable<Json>
        }
        Update: {
          coach_note?: string | null
          created_at?: string
          drill_id?: string | null
          focus_id?: string | null
          id?: string
          session_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "session_drills_drill_id_fkey"
            columns: ["drill_id"]
            isOneToOne: false
            referencedRelation: "coaching_drills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_drills_focus_id_fkey"
            columns: ["focus_id"]
            isOneToOne: false
            referencedRelation: "coaching_focuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_drills_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "coaching_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_focuses: {
        Row: {
          created_at: string
          focus_id: string | null
          id: string
          session_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          focus_id?: string | null
          id?: string
          session_id: string
          snapshot?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          focus_id?: string | null
          id?: string
          session_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "session_focuses_focus_id_fkey"
            columns: ["focus_id"]
            isOneToOne: false
            referencedRelation: "coaching_focuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_focuses_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "coaching_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      site_admin_cities: {
        Row: {
          city: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          city: string | null
          config: NonNullable<Json>
          created_at: string
          default_logo_url: string | null
          display_name: string | null
          id: string
          kind: string
          name: string
          sponsorship_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          config?: NonNullable<Json>
          created_at?: string
          default_logo_url?: string | null
          display_name?: string | null
          id?: string
          kind?: string
          name: string
          sponsorship_enabled?: boolean
          updated_at?: string
        }
        Update: {
          city?: string | null
          config?: NonNullable<Json>
          created_at?: string
          default_logo_url?: string | null
          display_name?: string | null
          id?: string
          kind?: string
          name?: string
          sponsorship_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      units_of_measure: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          category: string | null
          city: string
          contact_name: string | null
          created_at: string
          email: string | null
          gstin: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          city: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          city?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          gstin?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_notifications: {
        Row: {
          city: string | null
          created_at: string
          dedupe_key: string
          entity_id: string | null
          error: string | null
          event_type: string
          id: string
          provider_message_id: string | null
          recipient: string | null
          sent_at: string | null
          status: string
          template: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          dedupe_key: string
          entity_id?: string | null
          error?: string | null
          event_type: string
          id?: string
          provider_message_id?: string | null
          recipient?: string | null
          sent_at?: string | null
          status?: string
          template: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          dedupe_key?: string
          entity_id?: string | null
          error?: string | null
          event_type?: string
          id?: string
          provider_message_id?: string | null
          recipient?: string | null
          sent_at?: string | null
          status?: string
          template?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      admin_league_billing_rows: {
        Row: {
          billing_kind: string | null
          billing_name: string | null
          created_by: string | null
          id: string | null
          payer_profile_id: string | null
          registration_id: string | null
          team_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_membership_tax_terms: {
        Row: {
          amount: number | null
          cancelled_on: string | null
          city: string | null
          ends_on: string | null
          gst_amount: number | null
          id: string | null
          invoice_line_item_id: string | null
          label: string | null
          product_id: string | null
          refund_amount: number | null
          refund_transaction_id: string | null
          revenue_transaction_id: string | null
          sold_on: string | null
          starts_on: string | null
          status: string | null
          taxable_amount: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          cancelled_on?: string | null
          city?: string | null
          ends_on?: string | null
          gst_amount?: never
          id?: string | null
          invoice_line_item_id?: string | null
          label?: string | null
          product_id?: string | null
          refund_amount?: number | null
          refund_transaction_id?: string | null
          revenue_transaction_id?: string | null
          sold_on?: string | null
          starts_on?: string | null
          status?: string | null
          taxable_amount?: never
          user_id?: string | null
        }
        Update: {
          amount?: number | null
          cancelled_on?: string | null
          city?: string | null
          ends_on?: string | null
          gst_amount?: never
          id?: string | null
          invoice_line_item_id?: string | null
          label?: string | null
          product_id?: string | null
          refund_amount?: number | null
          refund_transaction_id?: string | null
          revenue_transaction_id?: string | null
          sold_on?: string | null
          starts_on?: string | null
          status?: string | null
          taxable_amount?: never
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "memberships_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_refund_transaction_id_fkey"
            columns: ["refund_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_revenue_transaction_id_fkey"
            columns: ["revenue_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_named_sales_billing_rows: {
        Row: {
          billing_context: string | null
          billing_kind: string | null
          billing_name: string | null
          id: string | null
          payer_profile_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      admin_revenue_tax_rows: {
        Row: {
          amount: number | null
          booking_id: string | null
          city: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          gateway_name: string | null
          gateway_order_ref: string | null
          gateway_payment_ref: string | null
          guest_email: string | null
          guest_name: string | null
          guest_phone: string | null
          hours_transaction_id: string | null
          id: string | null
          metadata: Json | null
          net_amount: number | null
          original_transaction_id: string | null
          product_id: string | null
          revenue_date: string | null
          source_ref: string | null
          status: string | null
          tax_document_gst: number | null
          tax_document_id: string | null
          tax_document_total: number | null
          tax_source: string | null
          transaction_type: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "revenue_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_hours_transaction_id_fkey"
            columns: ["hours_transaction_id"]
            isOneToOne: false
            referencedRelation: "hours_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_league_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_named_sales_billing_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "admin_revenue_tax_rows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_original_transaction_id_fkey"
            columns: ["original_transaction_id"]
            isOneToOne: false
            referencedRelation: "revenue_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_public"
            referencedColumns: ["id"]
          },
        ]
      }
      city_invoice_identity: {
        Row: {
          address: string | null
          address_line2: string | null
          authorised_signatory_name: string | null
          bank_account_holder: string | null
          bank_account_no: string | null
          bank_branch: string | null
          bank_ifsc: string | null
          bank_name: string | null
          bank_swift: string | null
          brand_color: string | null
          cin: string | null
          city: string | null
          copy_labels: Json | null
          country: string | null
          declaration: string | null
          default_place_of_supply: string | null
          default_sac_code: string | null
          default_service_gst_rate: number | null
          due_date_offset_days: number | null
          einvoice_enabled: boolean | null
          email: string | null
          footer_note: string | null
          gstin: string | null
          invoice_prefix: string | null
          invoice_settings_id: string | null
          invoice_start_number: number | null
          is_gst_registered: boolean | null
          jurisdiction: string | null
          legal_name: string | null
          logo_url: string | null
          msme_no: string | null
          pan: string | null
          payment_instructions: string | null
          payment_terms_label: string | null
          phone: string | null
          pincode: string | null
          reverse_charge_default: boolean | null
          show_signature: boolean | null
          show_upi_qr: boolean | null
          signature_url: string | null
          state: string | null
          state_code: string | null
          template: string | null
          template_overridden: boolean | null
          terms: string | null
          trade_name: string | null
          upi_id: string | null
          website: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      coach_student_contacts: {
        Row: {
          coach_id: string | null
          display_name: string | null
          email: string | null
          phone: string | null
          profile_id: string | null
          student_profile_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "coach_students_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "coach_student_contacts"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      corporate_account_cities: {
        Row: {
          city: string | null
          corporate_account_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_coach_contact: {
        Row: {
          coach_city: string | null
          coach_display_name: string | null
          coach_email: string | null
          coach_id: string | null
          coach_user_id: string | null
          student_profile_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "coach_students_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "coach_student_contacts"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_students_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["profile_id"]
          },
        ]
      }
      products_public: {
        Row: {
          badge: string | null
          bookable: boolean | null
          category: string | null
          city: string | null
          colors: string[] | null
          corporate_account_id: string | null
          created_at: string | null
          description: string | null
          duration_minutes: number | null
          gst_rate: number | null
          hsn_code: string | null
          id: string | null
          image_url: string | null
          in_stock: boolean | null
          item_type: string | null
          legacy_sku: string | null
          member_category_key: string | null
          membership_hours: number | null
          membership_validity_months: number | null
          name: string | null
          opening_stock: number | null
          price: number | null
          reorder_level: number | null
          reorder_quantity: number | null
          sac_code: string | null
          sizes: string[] | null
          sku: string | null
          sort_order: number | null
          unit_of_measure: string | null
          updated_at: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          bookable?: boolean | null
          category?: string | null
          city?: string | null
          colors?: string[] | null
          corporate_account_id?: string | null
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          gst_rate?: number | null
          hsn_code?: string | null
          id?: string | null
          image_url?: string | null
          in_stock?: boolean | null
          item_type?: string | null
          legacy_sku?: string | null
          member_category_key?: string | null
          membership_hours?: number | null
          membership_validity_months?: number | null
          name?: string | null
          opening_stock?: number | null
          price?: number | null
          reorder_level?: number | null
          reorder_quantity?: number | null
          sac_code?: string | null
          sizes?: string[] | null
          sku?: string | null
          sort_order?: number | null
          unit_of_measure?: string | null
          updated_at?: string | null
          vendor_id?: string | null
        }
        Update: {
          badge?: string | null
          bookable?: boolean | null
          category?: string | null
          city?: string | null
          colors?: string[] | null
          corporate_account_id?: string | null
          created_at?: string | null
          description?: string | null
          duration_minutes?: number | null
          gst_rate?: number | null
          hsn_code?: string | null
          id?: string | null
          image_url?: string | null
          in_stock?: boolean | null
          item_type?: string | null
          legacy_sku?: string | null
          member_category_key?: string | null
          membership_hours?: number | null
          membership_validity_months?: number | null
          name?: string | null
          opening_stock?: number | null
          price?: number | null
          reorder_level?: number | null
          reorder_quantity?: number | null
          sac_code?: string | null
          sizes?: string[] | null
          sku?: string | null
          sort_order?: number | null
          unit_of_measure?: string | null
          updated_at?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_corporate_account_id_fkey"
            columns: ["corporate_account_id"]
            isOneToOne: false
            referencedRelation: "corporate_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_member_category_key_fkey"
            columns: ["member_category_key"]
            isOneToOne: false
            referencedRelation: "member_categories"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          display_name: string | null
          handicap: number | null
          points: number | null
          preferred_city: string | null
          profile_id: string | null
          total_rounds: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          display_name?: string | null
          handicap?: number | null
          points?: number | null
          preferred_city?: string | null
          profile_id?: string | null
          total_rounds?: number | null
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          display_name?: string | null
          handicap?: number | null
          points?: number | null
          preferred_city?: string | null
          profile_id?: string | null
          total_rounds?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      adjust_member_points: {
        Args: {
          p_description?: string
          p_kind: string
          p_member_ref: string
          p_points: number
          p_reward_id?: string
        }
        Returns: Json
      }
      admin_add_managed_member: {
        Args: {
          _caller: string
          _email: string
          _name: string
          _phone: string
          _registration_id: string
        }
        Returns: Json
      }
      admin_adjust_member_hours: {
        Args: {
          _action: string
          _city: string
          _hours: number
          _note: string
          _profile_id: string
          _reason: string
          _request_id: string
        }
        Returns: Json
      }
      admin_create_managed_team: {
        Args: {
          _caller: string
          _league_city_id: string
          _league_id: string
          _league_location_id: string
          _members: Json
          _team_name: string
        }
        Returns: Json
      }
      admin_delete_managed_member: {
        Args: { _caller: string; _member_id: string }
        Returns: Json
      }
      admin_delete_team_registration: {
        Args: { _caller: string; _registration_id: string }
        Returns: Json
      }
      admin_get_bay_calendar_emails: {
        Args: Record<PropertyKey, never>
        Returns: {
          bay_id: string
          calendar_email: string
        }[]
      }
      admin_get_bay_config_calendar_emails: {
        Args: Record<PropertyKey, never>
        Returns: {
          calendar_email: string
          city: string
        }[]
      }
      admin_hours_booking_review: {
        Args: { _city?: string; _profile_id: string }
        Returns: Json
      }
      admin_link_hours_booking: {
        Args: { _booking_id: string; _transaction_id: string }
        Returns: undefined
      }
      admin_list_legacy_team_invites: {
        Args: { _caller: string; _league_id: string }
        Returns: {
          claimed_at: string
          email: string
          expires_at: string
          id: string
          invite_token: string
          invited_at: string
          status: string
          team_name: string
          team_registration_id: string
        }[]
      }
      admin_revoke_legacy_invite: {
        Args: { _caller: string; _invite_id: string }
        Returns: Json
      }
      admin_rotate_legacy_invite: {
        Args: { _caller: string; _invite_id: string }
        Returns: Json
      }
      admin_set_product_cost_price: {
        Args: { p_cost: number; p_id: string }
        Returns: undefined
      }
      admin_tax_exception_reason: {
        Args: { p_transaction: string }
        Returns: string
      }
      admin_update_managed_member: {
        Args: {
          _caller: string
          _email: string
          _member_id: string
          _name: string
          _phone: string
        }
        Returns: Json
      }
      admin_update_team_registration: {
        Args: {
          _caller: string
          _league_city_id: string
          _league_location_id: string
          _registration_id: string
          _team_name: string
          _team_size: number
        }
        Returns: Json
      }
      age_years: { Args: { _dob: string }; Returns: number }
      auto_create_invoice_for_revenue: {
        Args: { p_revenue_id: string }
        Returns: string
      }
      backfill_invoice_line_tax_codes: {
        Args: { _city?: string; _from_date: string; _to_date: string }
        Returns: number
      }
      backfill_missing_invoices: {
        Args: Record<PropertyKey, never>
        Returns: {
          invoice_id: string
          revenue_id: string
        }[]
      }
      bay_blockout_series_ranges: {
        Args: { p_city: string; p_from: string; p_to: string }
        Returns: {
          bay_id: string
          end_time: string
          reason: string
          series_id: string
          start_time: string
        }[]
      }
      bay_busy_ranges: {
        Args: {
          p_city: string
          p_exclude_hold?: string
          p_from: string
          p_to: string
        }
        Returns: {
          bay_id: string
          end_time: string
          kind: string
          start_time: string
        }[]
      }
      bay_day_schedule: {
        Args: { p_city: string; p_from: string; p_to: string }
        Returns: {
          bay_id: string
          end_time: string
          id: string
          kind: string
          label: string
          on_google: boolean
          session_type: string
          start_time: string
        }[]
      }
      booking_cancellation_amount: {
        Args: { p_fee: number; p_paid: number }
        Returns: number
      }
      booking_rate_day_type: {
        Args: { p_bay_id: string; p_start_time: string }
        Returns: string
      }
      caller_may_inspect_other_users: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_read_coaching_session: {
        Args: { _session_id: string }
        Returns: boolean
      }
      can_write_coaching_session: {
        Args: { _session_id: string }
        Returns: boolean
      }
      cancel_booking_with_clawback: {
        Args: { p_booking_id: string; p_cancelled_by?: string }
        Returns: Json
      }
      cancel_membership: {
        Args: {
          p_cancelled_on: string
          p_membership_id: string
          p_note: string
          p_refund_amount: number
          p_refund_method: string
        }
        Returns: Json
      }
      cancel_paid_booking_atomic: {
        Args: {
          p_actor: string
          p_admin?: boolean
          p_booking_id: string
          p_disposition?: string
        }
        Returns: Json
      }
      cancelled_invoice_tax_supported: {
        Args: { p_invoice: string }
        Returns: boolean
      }
      change_corporate_membership: {
        Args: { _account_id: string; _profile_id: string; _remove?: boolean }
        Returns: undefined
      }
      check_email_rate_limit: {
        Args: { p_max_per_hour?: number; p_user_id: string }
        Returns: boolean
      }
      city_has_no_gst: {
        Args: { p_city: string; p_day: string }
        Returns: boolean
      }
      claim_legacy_league_invite_by_token: {
        Args: { _invite_token: string; _user_id: string }
        Returns: Json
      }
      claim_legacy_league_invites: {
        Args: { _email: string; _user_id: string }
        Returns: number
      }
      claim_legacy_league_team_by_token: {
        Args: { _token: string; _user_id: string }
        Returns: Json
      }
      claim_pending_guest_booking: {
        Args: { _order_id: string }
        Returns: {
          amount: number
          bay_id: string | null
          bay_name: string | null
          calendar_email: string | null
          city: string
          coupon_code: string | null
          created_at: string
          currency: string
          discount_amount: number
          duration_minutes: number
          end_time: string
          error_message: string | null
          finalized_at: string | null
          guest_email: string
          guest_name: string
          guest_phone: string | null
          id: string
          num_players: number | null
          original_amount: number | null
          payment_gateway: string
          razorpay_order_id: string
          session_type: string | null
          start_time: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "pending_guest_bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      close_membership_hours: {
        Args: {
          p_actor: string
          p_membership_id: string
          p_note: string
          p_state: string
        }
        Returns: number
      }
      complete_birdie_renewal: {
        Args: { p_order_id: string; p_payment_id: string }
        Returns: Json
      }
      complete_customer_refund: {
        Args: { p_method: string; p_reference: string; p_request: string }
        Returns: Json
      }
      complete_hour_purchase: {
        Args: {
          p_amount: number
          p_city: string
          p_currency: string
          p_description: string
          p_hours: number
          p_order_id: string
          p_payment_id: string
          p_user_id: string
        }
        Returns: Json
      }
      complete_self_directed_training: {
        Args: { _drills?: Json; _focuses?: Json; _session: Json }
        Returns: string
      }
      confirm_legacy_corporate_payer: {
        Args: { _account_id: string; _booking_id: string }
        Returns: undefined
      }
      confirm_parental_consent: {
        Args: { _approve: boolean; _token: string }
        Returns: boolean
      }
      corporate_admin_profile_access: {
        Args: { _profile_id: string }
        Returns: boolean
      }
      correct_booking_date: {
        Args: {
          p_actor: string
          p_booking: string
          p_expected_end: string
          p_expected_start: string
          p_reason: string
          p_start: string
        }
        Returns: Json
      }
      correct_membership_dates: {
        Args: {
          p_expected_ends_on: string
          p_expected_starts_on: string
          p_expected_validity_months: number
          p_membership_id: string
          p_reason: string
          p_starts_on: string
          p_validity_months: number
        }
        Returns: Json
      }
      create_manual_invoice_atomic: {
        Args: {
          p_add_profile?: boolean
          p_booking?: Json
          p_invoice: Json
          p_lines: Json
          p_operation_id: string
        }
        Returns: Json
      }
      create_membership_record: {
        Args: {
          p_actor: string
          p_amount: number
          p_city: string
          p_credit_hours: boolean
          p_customer: string
          p_hours: number
          p_label: string
          p_line: string
          p_months: number
          p_product: string
          p_revenue: string
          p_sold_on: string
          p_starts_on: string
        }
        Returns: string
      }
      create_parental_consent_request: {
        Args: { _parent_email: string }
        Returns: Json
      }
      create_staff_credit_booking: {
        Args: {
          p_actor: string
          p_backdated?: boolean
          p_bay: string
          p_count: number
          p_credit: number
          p_currency: string
          p_customer: string
          p_end: string
          p_method: string
          p_parent?: string
          p_reference?: string
          p_request: string
          p_session: string
          p_start: string
          p_total: number
        }
        Returns: Json
      }
      credit_available: {
        Args: { p_currency: string; p_customer: string; p_exclude?: string }
        Returns: number
      }
      credit_customer_key: { Args: { p_id: string }; Returns: string }
      customer_report: {
        Args: {
          _as_of?: string
          _city?: string
          _dir?: string
          _from?: string
          _limit?: number
          _offset?: number
          _preferred_city?: string
          _preset?: string
          _profile_id?: string
          _search?: string
          _sort?: string
          _to?: string
          _type?: string
          _visited_city?: string
        }
        Returns: Json
      }
      customer_report_attention: {
        Args: {
          _day: string
          _hours: number
          _last: string
          _mode: string
          _next: string
          _visits: number
        }
        Returns: boolean
      }
      customer_report_preset: {
        Args: {
          _as_of: string
          _count: number
          _first: string
          _from: string
          _hours: number
          _last: string
          _next: string
          _preset: string
          _to: string
        }
        Returns: boolean
      }
      customer_report_visit: {
        Args: {
          _as_of: string
          _billing: string
          _hours_paid: boolean
          _invoice: string
          _start: string
          _status: string
        }
        Returns: boolean
      }
      decide_age_consent_request: {
        Args: { _approve: boolean; _token: string }
        Returns: boolean
      }
      decrement_user_points_safe: {
        Args: { p_delta: number; p_user_id: string }
        Returns: number
      }
      delete_invoice_atomic: { Args: { p_invoice_id: string }; Returns: Json }
      expire_membership_hours: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finalize_credit_booking: {
        Args: { p_order: string; p_payment?: string }
        Returns: Json
      }
      generate_product_sku: {
        Args: {
          _category: string
          _city: string
          _item_type: string
          _name: string
        }
        Returns: string
      }
      get_advance_balance: { Args: { p_customer_id: string }; Returns: number }
      get_age_consent_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_hours_balance: { Args: { p_user_id: string }; Returns: number }
      get_next_invoice_number: {
        Args: {
          p_doc_type?: string
          p_fy_id: string
          p_gstin: string
          p_prefix?: string
          p_start?: number
        }
        Returns: string
      }
      get_product_cost_prices: {
        Args: { p_ids?: string[] }
        Returns: {
          cost_price: number
          id: string
        }[]
      }
      get_user_tenant_ids: { Args: { _user_id: string }; Returns: string[] }
      get_vendor_advance_balance: {
        Args: { p_vendor_id: string }
        Returns: number
      }
      grant_site_admin_with_cities: {
        Args: { p_cities: string[]; p_user_id: string }
        Returns: undefined
      }
      has_city_access: {
        Args: { _city: string; _user_id: string }
        Returns: boolean
      }
      has_league_role: {
        Args: {
          _role: Database["public"]["Enums"]["league_role_type"]
          _tenant_id: string
          _user_id: string
        }
        Returns: boolean
      }
      has_league_role_for_league: {
        Args: {
          _league_id: string
          _role: Database["public"]["Enums"]["league_role_type"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_user_points: {
        Args: { p_delta: number; p_user_id: string }
        Returns: number
      }
      is_admin_or_site_admin: { Args: { _user_id: string }; Returns: boolean }
      is_coach: { Args: { _user_id: string }; Returns: boolean }
      is_coach_of_student: {
        Args: { _student_profile_id: string }
        Returns: boolean
      }
      is_franchise_or_site_admin: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      is_minor: { Args: { _user_id: string }; Returns: boolean }
      is_qc_tenant_admin: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      link_managed_member_on_login: {
        Args: { _email: string; _user_id: string }
        Returns: Json
      }
      lookup_age_consent_request: {
        Args: { _token: string }
        Returns: {
          display_name: string
          expires_at: string
          parent_email: string
          status: string
          user_id: string
        }[]
      }
      lookup_parental_consent_token: {
        Args: { _token: string }
        Returns: {
          display_name: string
          parent_email: string
          status: string
          user_id: string
        }[]
      }
      mark_parental_consent_email: {
        Args: { _request_id: string; _sent: boolean }
        Returns: undefined
      }
      member_age_consent_allows_writes: {
        Args: { _user_id: string }
        Returns: boolean
      }
      member_credit_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      member_document_access: { Args: { p_profile: string }; Returns: boolean }
      member_hours_key: { Args: { p_customer: string }; Returns: string }
      membership_end_date: {
        Args: { p_months: number; p_start: string }
        Returns: string
      }
      membership_hours_clamp: {
        Args: { p_balance: number; p_key: string }
        Returns: undefined
      }
      needs_reconsent: { Args: { _user_id: string }; Returns: Json }
      promote_legacy_team_member: {
        Args: { _registration_id: string; _user_id: string }
        Returns: Json
      }
      promote_managed_team_member: {
        Args: { _member_id: string }
        Returns: Json
      }
      qc_public_board: { Args: { _competition_id: string }; Returns: Json }
      record_consent: {
        Args: {
          _consent_type: string
          _email?: string
          _granted: boolean
          _policy_version?: string
          _user_agent?: string
        }
        Returns: string
      }
      record_refund: {
        Args: {
          p_amount: number
          p_description: string
          p_gateway_name?: string
          p_metadata?: Json
          p_original_transaction_id: string
          p_revenue_date?: string
          p_source_ref: string
        }
        Returns: string
      }
      record_revenue: {
        Args: {
          p_amount: number
          p_booking_id?: string
          p_city?: string
          p_currency?: string
          p_description: string
          p_gateway_name?: string
          p_guest_email?: string
          p_guest_name?: string
          p_hours_transaction_id?: string
          p_metadata?: Json
          p_product_id?: string
          p_revenue_date?: string
          p_source_ref: string
          p_transaction_type: string
          p_user_id?: string
        }
        Returns: string
      }
      recorded_taxable_amount: {
        Args: {
          p_amount: number
          p_cgst: number
          p_igst: number
          p_sgst: number
          p_total: number
        }
        Returns: number
      }
      register_corporate_member: {
        Args: {
          _account_ids?: string[]
          _city?: string
          _email?: string
          _name: string
          _phone?: string
        }
        Returns: Json
      }
      release_booking_credit: {
        Args: { p_request: string }
        Returns: undefined
      }
      release_pending_guest_booking: {
        Args: { _error?: string; _order_id: string }
        Returns: undefined
      }
      remove_bay_blockout_occurrence: {
        Args: { p_date: string; p_scope: string; p_series: string }
        Returns: undefined
      }
      reserve_bay_slot: {
        Args: {
          p_bay_type: string
          p_city: string
          p_end: string
          p_exclude_hold?: string
          p_hold_minutes?: number
          p_preferred_bay: string
          p_start: string
        }
        Returns: {
          bay_id: string
          hold_id: string
        }[]
      }
      reserve_booking_credit: {
        Args: {
          p_city: string
          p_credit?: number
          p_currency: string
          p_customer: string
          p_payload: Json
          p_request: string
          p_total: number
        }
        Returns: Json
      }
      resolve_corporate_revenue_name: {
        Args: {
          _booking: string
          _city: string
          _original: string
          _revenue: string
        }
        Returns: string
      }
      resolve_product_for_revenue: {
        Args: {
          p_booking_id: string
          p_city: string
          p_hours_transaction_id: string
          p_metadata: Json
          p_revenue_id: string
          p_transaction_type: string
        }
        Returns: string
      }
      set_checkout_gateway: { Args: { _gateway_id: string }; Returns: string }
      set_corporate_memberships: {
        Args: { _account_ids: string[]; _profile_id: string }
        Returns: undefined
      }
      site_admin_has_city: {
        Args: { _city: string; _user_id: string }
        Returns: boolean
      }
      submit_age_declaration: {
        Args: {
          _accept_policies: boolean
          _is_adult: boolean
          _marketing_opt_in?: boolean
          _user_agent?: string
        }
        Returns: Json
      }
      try_claim_pending_guest_booking: {
        Args: { _order_id: string }
        Returns: {
          claimed: boolean
          current_status: string
          existing_booking_id: string
        }[]
      }
      update_staff_member_profile: {
        Args: {
          p_city: string
          p_email: string
          p_member_since: string
          p_name: string
          p_phone: string
          p_profile: string
        }
        Returns: {
          apple_user_id: string | null
          avatar_url: string | null
          billing_mode: string
          corporate_account_id: string | null
          created_at: string
          date_of_birth: string | null
          display_name: string | null
          email: string | null
          extended_hours_access: boolean
          handicap: number | null
          id: string
          member_since: string | null
          parent_consent_at: string | null
          parent_consent_status: string | null
          parent_consent_token: string | null
          parent_email: string | null
          phone: string | null
          points: number | null
          preferred_city: string | null
          tier: string | null
          total_rounds: number | null
          updated_at: string
          user_id: string | null
          user_type: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_member_hours: {
        Args: { p_hours: number; p_user_id: string }
        Returns: undefined
      }
      validate_corporate_booking: {
        Args: {
          _account_id: string
          _caller: string
          _city: string
          _profile_ref: string
        }
        Returns: string
      }
      validate_corporate_invoice_items: {
        Args: {
          _account_id: string
          _booking_ids: string[]
          _city: string
          _coaching_ids: string[]
        }
        Returns: undefined
      }
      validate_coupon: {
        Args: { p_code: string; p_session_id?: string; p_user_id?: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "site_admin" | "user" | "coach"
      league_format:
        | "stroke_play"
        | "match_play"
        | "stableford"
        | "scramble"
        | "best_ball"
        | "skins"
      league_role_type: "franchise_admin" | "league_admin" | "player"
      league_status: "draft" | "active" | "completed" | "archived"
      score_entry_method: "photo_ocr" | "manual" | "api" | "not_set"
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
    Enums: {
      app_role: ["admin", "site_admin", "user", "coach"],
      league_format: [
        "stroke_play",
        "match_play",
        "stableford",
        "scramble",
        "best_ball",
        "skins",
      ],
      league_role_type: ["franchise_admin", "league_admin", "player"],
      league_status: ["draft", "active", "completed", "archived"],
      score_entry_method: ["photo_ocr", "manual", "api", "not_set"],
    },
  },
} as const
