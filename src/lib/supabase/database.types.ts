export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      appointment_private_notes: {
        Row: {
          appointment_id: string;
          body: string;
          created_at: string;
          master_id: string;
          updated_at: string;
        };
        Insert: {
          appointment_id: string;
          body: string;
          created_at?: string;
          master_id: string;
          updated_at?: string;
        };
        Update: {
          appointment_id?: string;
          body?: string;
          created_at?: string;
          master_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appointment_private_notes_master_id_appointment_id_fkey";
            columns: ["master_id", "appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      appointments: {
        Row: {
          cancellation_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: Database["public"]["Enums"]["cancelled_by"] | null;
          client_id: string | null;
          corrects_appointment_id: string | null;
          created_at: string;
          deposit_amount: number | null;
          ends_at: string;
          guest_name: string | null;
          id: string;
          is_late_cancellation: boolean;
          kind: Database["public"]["Enums"]["service_kind"] | null;
          location: string | null;
          master_id: string;
          notes: string | null;
          origin: Database["public"]["Enums"]["appointment_origin"];
          price: number | null;
          service_id: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["appointment_status"];
          time_range: unknown | null;
          updated_at: string;
          zone: Database["public"]["Enums"]["treatment_zone"] | null;
        };
        Insert: {
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: Database["public"]["Enums"]["cancelled_by"] | null;
          client_id?: string | null;
          corrects_appointment_id?: string | null;
          created_at?: string;
          deposit_amount?: number | null;
          ends_at: string;
          guest_name?: string | null;
          id?: string;
          is_late_cancellation?: boolean;
          kind?: Database["public"]["Enums"]["service_kind"] | null;
          location?: string | null;
          master_id: string;
          notes?: string | null;
          origin?: Database["public"]["Enums"]["appointment_origin"];
          price?: number | null;
          service_id?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          time_range?: never;
          updated_at?: string;
          zone?: Database["public"]["Enums"]["treatment_zone"] | null;
        };
        Update: {
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: Database["public"]["Enums"]["cancelled_by"] | null;
          client_id?: string | null;
          corrects_appointment_id?: string | null;
          created_at?: string;
          deposit_amount?: number | null;
          ends_at?: string;
          guest_name?: string | null;
          id?: string;
          is_late_cancellation?: boolean;
          kind?: Database["public"]["Enums"]["service_kind"] | null;
          location?: string | null;
          master_id?: string;
          notes?: string | null;
          origin?: Database["public"]["Enums"]["appointment_origin"];
          price?: number | null;
          service_id?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["appointment_status"];
          time_range?: never;
          updated_at?: string;
          zone?: Database["public"]["Enums"]["treatment_zone"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "appointments_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "appointments_master_id_corrects_appointment_id_fkey";
            columns: ["master_id", "corrects_appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "appointments_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_master_id_service_id_fkey";
            columns: ["master_id", "service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      availability_rules: {
        Row: {
          created_at: string;
          end_time: string;
          id: string;
          master_id: string;
          start_time: string;
          updated_at: string;
          valid_from: string | null;
          valid_to: string | null;
          weekday: number;
        };
        Insert: {
          created_at?: string;
          end_time: string;
          id?: string;
          master_id: string;
          start_time: string;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
          weekday: number;
        };
        Update: {
          created_at?: string;
          end_time?: string;
          id?: string;
          master_id?: string;
          start_time?: string;
          updated_at?: string;
          valid_from?: string | null;
          valid_to?: string | null;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "availability_rules_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
      blocked_periods: {
        Row: {
          created_at: string;
          ends_at: string;
          id: string;
          master_id: string;
          period: unknown | null;
          reason: string | null;
          starts_at: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          ends_at: string;
          id?: string;
          master_id: string;
          period?: never;
          reason?: string | null;
          starts_at: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string;
          id?: string;
          master_id?: string;
          period?: never;
          reason?: string | null;
          starts_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocked_periods_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_requests: {
        Row: {
          appointment_id: string | null;
          client_id: string;
          client_note: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          expires_at: string;
          id: string;
          kind: Database["public"]["Enums"]["booking_request_kind"];
          master_id: string;
          master_note: string | null;
          original_ends_at: string | null;
          original_starts_at: string | null;
          requested_ends_at: string;
          requested_range: unknown | null;
          requested_starts_at: string;
          resulting_appointment_id: string | null;
          service_id: string | null;
          status: Database["public"]["Enums"]["booking_request_status"];
          updated_at: string;
        };
        Insert: {
          appointment_id?: string | null;
          client_id: string;
          client_note?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          expires_at: string;
          id?: string;
          kind: Database["public"]["Enums"]["booking_request_kind"];
          master_id: string;
          master_note?: string | null;
          original_ends_at?: string | null;
          original_starts_at?: string | null;
          requested_ends_at: string;
          requested_range?: never;
          requested_starts_at: string;
          resulting_appointment_id?: string | null;
          service_id?: string | null;
          status?: Database["public"]["Enums"]["booking_request_status"];
          updated_at?: string;
        };
        Update: {
          appointment_id?: string | null;
          client_id?: string;
          client_note?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          expires_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["booking_request_kind"];
          master_id?: string;
          master_note?: string | null;
          original_ends_at?: string | null;
          original_starts_at?: string | null;
          requested_ends_at?: string;
          requested_range?: never;
          requested_starts_at?: string;
          resulting_appointment_id?: string | null;
          service_id?: string | null;
          status?: Database["public"]["Enums"]["booking_request_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "booking_requests_master_id_appointment_id_fkey";
            columns: ["master_id", "appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "booking_requests_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "booking_requests_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_requests_master_id_resulting_appointment_id_fkey";
            columns: ["master_id", "resulting_appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "booking_requests_master_id_service_id_fkey";
            columns: ["master_id", "service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      client_notes: {
        Row: {
          body: string;
          client_id: string;
          created_at: string;
          id: string;
          master_id: string;
          updated_at: string;
        };
        Insert: {
          body: string;
          client_id: string;
          created_at?: string;
          id?: string;
          master_id: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          master_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "client_notes_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      client_notifications: {
        Row: {
          appointment_id: string;
          client_id: string;
          created_at: string;
          id: string;
          kind: string;
          master_id: string;
          new_ends_at: string;
          new_starts_at: string;
          old_ends_at: string;
          old_starts_at: string;
          read_at: string | null;
        };
        Insert: {
          appointment_id: string;
          client_id: string;
          created_at?: string;
          id?: string;
          kind?: string;
          master_id: string;
          new_ends_at: string;
          new_starts_at: string;
          old_ends_at: string;
          old_starts_at: string;
          read_at?: string | null;
        };
        Update: {
          appointment_id?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          master_id?: string;
          new_ends_at?: string;
          new_starts_at?: string;
          old_ends_at?: string;
          old_starts_at?: string;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "client_notifications_master_id_appointment_id_fkey";
            columns: ["master_id", "appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "client_notifications_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "client_notifications_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
      clients: {
        Row: {
          birth_date: string | null;
          created_at: string;
          deactivated_at: string | null;
          email: string | null;
          first_name: string | null;
          full_name: string; // generated, never null (first/last name or @instagram)
          id: string;
          instagram: string | null;
          invite_expires_at: string | null;
          invite_token_hash: string | null;
          joined_at: string | null;
          last_name: string | null;
          master_id: string;
          phone: string | null;
          photo_consent_at: string | null;
          preferred_locale: Database["public"]["Enums"]["app_locale"] | null;
          source: string | null;
          status: Database["public"]["Enums"]["client_status"];
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          birth_date?: string | null;
          created_at?: string;
          deactivated_at?: string | null;
          email?: string | null;
          first_name?: string | null;
          full_name?: never;
          id?: string;
          instagram?: string | null;
          invite_expires_at?: string | null;
          invite_token_hash?: string | null;
          joined_at?: string | null;
          last_name?: string | null;
          master_id: string;
          phone?: string | null;
          photo_consent_at?: string | null;
          preferred_locale?: Database["public"]["Enums"]["app_locale"] | null;
          source?: string | null;
          status?: Database["public"]["Enums"]["client_status"];
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          birth_date?: string | null;
          created_at?: string;
          deactivated_at?: string | null;
          email?: string | null;
          first_name?: string | null;
          full_name?: never;
          id?: string;
          instagram?: string | null;
          invite_expires_at?: string | null;
          invite_token_hash?: string | null;
          joined_at?: string | null;
          last_name?: string | null;
          master_id?: string;
          phone?: string | null;
          photo_consent_at?: string | null;
          preferred_locale?: Database["public"]["Enums"]["app_locale"] | null;
          source?: string | null;
          status?: Database["public"]["Enums"]["client_status"];
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "clients_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
      masters: {
        Row: {
          address: string | null;
          booking_mode: Database["public"]["Enums"]["booking_mode"];
          buffer_minutes: number;
          business_name: string | null;
          created_at: string;
          currency: string;
          default_locale: Database["public"]["Enums"]["app_locale"];
          display_name: string;
          id: string;
          instagram: string | null;
          late_cancel_hours: number;
          max_booking_horizon_days: number;
          min_booking_notice_minutes: number;
          phone: string | null;
          request_hold_hours: number;
          slot_interval_minutes: number;
          timezone: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          address?: string | null;
          booking_mode?: Database["public"]["Enums"]["booking_mode"];
          buffer_minutes?: number;
          business_name?: string | null;
          created_at?: string;
          currency?: string;
          default_locale?: Database["public"]["Enums"]["app_locale"];
          display_name: string;
          id?: string;
          instagram?: string | null;
          late_cancel_hours?: number;
          max_booking_horizon_days?: number;
          min_booking_notice_minutes?: number;
          phone?: string | null;
          request_hold_hours?: number;
          slot_interval_minutes?: number;
          timezone?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          address?: string | null;
          booking_mode?: Database["public"]["Enums"]["booking_mode"];
          buffer_minutes?: number;
          business_name?: string | null;
          created_at?: string;
          currency?: string;
          default_locale?: Database["public"]["Enums"]["app_locale"];
          display_name?: string;
          id?: string;
          instagram?: string | null;
          late_cancel_hours?: number;
          max_booking_horizon_days?: number;
          min_booking_notice_minutes?: number;
          phone?: string | null;
          request_hold_hours?: number;
          slot_interval_minutes?: number;
          timezone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      procedure_photos: {
        Row: {
          bytes: number | null;
          client_id: string;
          created_at: string;
          height: number | null;
          id: string;
          kind: Database["public"]["Enums"]["photo_kind"];
          master_id: string;
          record_id: string;
          storage_path: string;
          thumb_path: string;
          width: number | null;
        };
        Insert: {
          bytes?: number | null;
          client_id: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          kind: Database["public"]["Enums"]["photo_kind"];
          master_id: string;
          record_id: string;
          storage_path: string;
          thumb_path: string;
          width?: number | null;
        };
        Update: {
          bytes?: number | null;
          client_id?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          kind?: Database["public"]["Enums"]["photo_kind"];
          master_id?: string;
          record_id?: string;
          storage_path?: string;
          thumb_path?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "procedure_photos_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "procedure_photos_master_id_record_id_fkey";
            columns: ["master_id", "record_id"];
            isOneToOne: false;
            referencedRelation: "procedure_records";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      procedure_pigments: {
        Row: {
          batch_number: string | null;
          brand: string | null;
          color_name: string | null;
          id: string;
          master_id: string;
          mix_ratio: string | null;
          position: number;
          record_id: string;
        };
        Insert: {
          batch_number?: string | null;
          brand?: string | null;
          color_name?: string | null;
          id?: string;
          master_id: string;
          mix_ratio?: string | null;
          position?: number;
          record_id: string;
        };
        Update: {
          batch_number?: string | null;
          brand?: string | null;
          color_name?: string | null;
          id?: string;
          master_id?: string;
          mix_ratio?: string | null;
          position?: number;
          record_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "procedure_pigments_master_id_record_id_fkey";
            columns: ["master_id", "record_id"];
            isOneToOne: false;
            referencedRelation: "procedure_records";
            referencedColumns: ["master_id", "id"];
          },
        ];
      };
      procedure_records: {
        Row: {
          appointment_id: string | null;
          client_id: string;
          correction_weeks_max: number | null;
          correction_weeks_min: number | null;
          created_at: string;
          id: string;
          master_id: string;
          needle: string | null;
          notes: string | null;
          performed_on: string;
          refresh_months_max: number | null;
          refresh_months_min: number | null;
          technique: string | null;
          updated_at: string;
          voltage: string | null;
          zone: Database["public"]["Enums"]["treatment_zone"];
        };
        Insert: {
          appointment_id?: string | null;
          client_id: string;
          correction_weeks_max?: number | null;
          correction_weeks_min?: number | null;
          created_at?: string;
          id?: string;
          master_id: string;
          needle?: string | null;
          notes?: string | null;
          performed_on: string;
          refresh_months_max?: number | null;
          refresh_months_min?: number | null;
          technique?: string | null;
          updated_at?: string;
          voltage?: string | null;
          zone: Database["public"]["Enums"]["treatment_zone"];
        };
        Update: {
          appointment_id?: string | null;
          client_id?: string;
          correction_weeks_max?: number | null;
          correction_weeks_min?: number | null;
          created_at?: string;
          id?: string;
          master_id?: string;
          needle?: string | null;
          notes?: string | null;
          performed_on?: string;
          refresh_months_max?: number | null;
          refresh_months_min?: number | null;
          technique?: string | null;
          updated_at?: string;
          voltage?: string | null;
          zone?: Database["public"]["Enums"]["treatment_zone"];
        };
        Relationships: [
          {
            foreignKeyName: "procedure_records_master_id_appointment_id_fkey";
            columns: ["master_id", "appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "procedure_records_master_id_client_id_fkey";
            columns: ["master_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["master_id", "id"];
          },
          {
            foreignKeyName: "procedure_records_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          locale: Database["public"]["Enums"]["app_locale"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          full_name?: string | null;
          locale?: Database["public"]["Enums"]["app_locale"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          locale?: Database["public"]["Enums"]["app_locale"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      services: {
        Row: {
          color: string | null;
          correction_price: number | null;
          correction_weeks_max: number | null;
          correction_weeks_min: number | null;
          created_at: string;
          deposit_amount: number;
          description: string | null;
          duration_minutes: number;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["service_kind"];
          master_id: string;
          name: string;
          online_booking: boolean;
          position: number;
          price: number;
          refresh_months_max: number | null;
          refresh_months_min: number | null;
          updated_at: string;
          zone: Database["public"]["Enums"]["treatment_zone"];
        };
        Insert: {
          color?: string | null;
          correction_price?: number | null;
          correction_weeks_max?: number | null;
          correction_weeks_min?: number | null;
          created_at?: string;
          deposit_amount?: number;
          description?: string | null;
          duration_minutes: number;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["service_kind"];
          master_id: string;
          name: string;
          online_booking?: boolean;
          position?: number;
          price?: number;
          refresh_months_max?: number | null;
          refresh_months_min?: number | null;
          updated_at?: string;
          zone?: Database["public"]["Enums"]["treatment_zone"];
        };
        Update: {
          color?: string | null;
          correction_price?: number | null;
          correction_weeks_max?: number | null;
          correction_weeks_min?: number | null;
          created_at?: string;
          deposit_amount?: number;
          description?: string | null;
          duration_minutes?: number;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["service_kind"];
          master_id?: string;
          name?: string;
          online_booking?: boolean;
          position?: number;
          price?: number;
          refresh_months_max?: number | null;
          refresh_months_min?: number | null;
          updated_at?: string;
          zone?: Database["public"]["Enums"]["treatment_zone"];
        };
        Relationships: [
          {
            foreignKeyName: "services_master_id_fkey";
            columns: ["master_id"];
            isOneToOne: false;
            referencedRelation: "masters";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      procedure_reminders: {
        Row: {
          client_id: string | null;
          due_from: string | null;
          due_to: string | null;
          kind: string | null;
          master_id: string | null;
          performed_on: string | null;
          record_id: string | null;
          status: string | null;
          visit_id: string | null;
          visit_starts_at: string | null;
          zone: Database["public"]["Enums"]["treatment_zone"] | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      accept_client_invite: { Args: { p_token: string }; Returns: string };
      approve_booking_request: { Args: { p_note?: string; p_request_id: string }; Returns: string };
      create_client_invite: { Args: { p_client_id: string; p_valid_days?: number }; Returns: string };
      expire_my_stale_requests: { Args: never; Returns: undefined };
      get_available_slots: { Args: { p_from: string; p_master_id: string; p_reschedule_appointment?: string; p_service_id?: string; p_to: string }; Returns: { starts_at: string; ends_at: string }[] };
      get_invite_info: { Args: { p_token: string }; Returns: { master_name: string; business_name: string; client_name: string }[] };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      reject_booking_request: { Args: { p_note?: string; p_request_id: string }; Returns: undefined };
      request_appointment_change: { Args: { p_appointment_id: string; p_new_starts_at: string; p_note?: string }; Returns: string };
      request_booking: { Args: { p_master_id: string; p_note?: string; p_service_id: string; p_starts_at: string }; Returns: Json };
      update_my_client_info: { Args: { p_birth_date: string; p_client_id: string; p_instagram: string; p_phone: string }; Returns: undefined };
      withdraw_booking_request: { Args: { p_request_id: string }; Returns: undefined };
    };
    Enums: {
      app_locale: "uk" | "cs" | "en";
      appointment_origin: "master" | "client_auto_booking" | "request_approval";
      appointment_status: "confirmed" | "completed" | "cancelled" | "no_show";
      booking_mode: "automatic" | "manual";
      booking_request_kind: "new" | "change";
      booking_request_status: "pending" | "approved" | "rejected" | "expired" | "withdrawn";
      cancelled_by: "master" | "client";
      client_status: "active" | "inactive";
      photo_kind: "before" | "after" | "healed";
      service_kind: "consultation" | "primary" | "correction" | "refresh" | "removal" | "other";
      treatment_zone: "brows" | "lips" | "eyes" | "other";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export const Constants = {
  public: {
    Enums: {
      app_locale: ["uk", "cs", "en"],
      appointment_origin: ["master", "client_auto_booking", "request_approval"],
      appointment_status: ["confirmed", "completed", "cancelled", "no_show"],
      booking_mode: ["automatic", "manual"],
      booking_request_kind: ["new", "change"],
      booking_request_status: ["pending", "approved", "rejected", "expired", "withdrawn"],
      cancelled_by: ["master", "client"],
      client_status: ["active", "inactive"],
      photo_kind: ["before", "after", "healed"],
      service_kind: ["consultation", "primary", "correction", "refresh", "removal", "other"],
      treatment_zone: ["brows", "lips", "eyes", "other"],
    },
  },
} as const;
