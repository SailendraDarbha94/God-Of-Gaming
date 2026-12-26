export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      areas: {
        Row: {
          city_id: string;
          created_at: string;
          id: string;
          lat: number;
          lng: number;
          name: string;
          slug: string;
          updated_at: string;
        };
        Insert: {
          city_id: string;
          created_at?: string;
          id?: string;
          lat: number;
          lng: number;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          city_id?: string;
          created_at?: string;
          id?: string;
          lat?: number;
          lng?: number;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'areas_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      booking_seats: {
        Row: {
          booking_id: string;
          created_at: string;
          during: unknown;
          id: string;
          released_at: string | null;
          station_id: string;
          station_label: string;
        };
        Insert: {
          booking_id: string;
          created_at?: string;
          during: unknown;
          id?: string;
          released_at?: string | null;
          station_id: string;
          station_label: string;
        };
        Update: {
          booking_id?: string;
          created_at?: string;
          during?: unknown;
          id?: string;
          released_at?: string | null;
          station_id?: string;
          station_label?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'booking_seats_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'booking_details';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_seats_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'bookings';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_seats_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'my_booking_details';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_seats_booking_id_fkey';
            columns: ['booking_id'];
            isOneToOne: false;
            referencedRelation: 'partner_booking_details';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'booking_seats_station_id_fkey';
            columns: ['station_id'];
            isOneToOne: false;
            referencedRelation: 'stations';
            referencedColumns: ['id'];
          },
        ];
      };
      bookings: {
        Row: {
          acknowledged_at: string | null;
          acknowledged_by: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string;
          cafe_name: string;
          cafe_slug: string;
          cancel_reason: string | null;
          checked_in_at: string | null;
          checked_in_by: string | null;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          ends_at: string;
          group_rates_paise: number[];
          hold_expires_at: string | null;
          hourly_rate_paise: number;
          id: string;
          lock_fee_paise: number;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number;
          source: Database['public']['Enums']['booking_source'];
          starts_at: string;
          status: Database['public']['Enums']['booking_status'];
          tier_id: string;
          tier_kind: Database['public']['Enums']['station_kind'];
          tier_name: string;
          total_paise: number;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          block_kind?: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string;
          cafe_name: string;
          cafe_slug: string;
          cancel_reason?: string | null;
          checked_in_at?: string | null;
          checked_in_by?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at: string;
          group_rates_paise?: number[];
          hold_expires_at?: string | null;
          hourly_rate_paise: number;
          id?: string;
          lock_fee_paise?: number;
          no_show_grace_minutes?: number | null;
          note?: string | null;
          player_count?: number | null;
          seat_count: number;
          source?: Database['public']['Enums']['booking_source'];
          starts_at: string;
          status?: Database['public']['Enums']['booking_status'];
          tier_id: string;
          tier_kind: Database['public']['Enums']['station_kind'];
          tier_name: string;
          total_paise: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          block_kind?: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id?: string;
          cafe_name?: string;
          cafe_slug?: string;
          cancel_reason?: string | null;
          checked_in_at?: string | null;
          checked_in_by?: string | null;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string;
          group_rates_paise?: number[];
          hold_expires_at?: string | null;
          hourly_rate_paise?: number;
          id?: string;
          lock_fee_paise?: number;
          no_show_grace_minutes?: number | null;
          note?: string | null;
          player_count?: number | null;
          seat_count?: number;
          source?: Database['public']['Enums']['booking_source'];
          starts_at?: string;
          status?: Database['public']['Enums']['booking_status'];
          tier_id?: string;
          tier_kind?: Database['public']['Enums']['station_kind'];
          tier_name?: string;
          total_paise?: number;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'station_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_closures: {
        Row: {
          cafe_id: string;
          created_at: string;
          created_by: string | null;
          during: unknown;
          id: string;
          note: string | null;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          created_by?: string | null;
          during: unknown;
          id?: string;
          note?: string | null;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          created_by?: string | null;
          during?: unknown;
          id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_closures_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_closures_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_games: {
        Row: {
          cafe_id: string;
          game_id: string;
        };
        Insert: {
          cafe_id: string;
          game_id: string;
        };
        Update: {
          cafe_id?: string;
          game_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_games_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_games_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_games_game_id_fkey';
            columns: ['game_id'];
            isOneToOne: false;
            referencedRelation: 'games';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_hours: {
        Row: {
          cafe_id: string;
          closes_at: string;
          id: string;
          is_overnight: boolean;
          opens_at: string;
          weekday: number;
        };
        Insert: {
          cafe_id: string;
          closes_at: string;
          id?: string;
          is_overnight?: boolean;
          opens_at: string;
          weekday: number;
        };
        Update: {
          cafe_id?: string;
          closes_at?: string;
          id?: string;
          is_overnight?: boolean;
          opens_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_hours_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_hours_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_images: {
        Row: {
          alt: string;
          cafe_id: string;
          id: string;
          sort_order: number;
          url: string;
        };
        Insert: {
          alt?: string;
          cafe_id: string;
          id?: string;
          sort_order?: number;
          url: string;
        };
        Update: {
          alt?: string;
          cafe_id?: string;
          id?: string;
          sort_order?: number;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_images_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_images_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          cafe_id: string;
          created_at: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          phone: string;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database['public']['Enums']['cafe_member_role'];
        };
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          cafe_id: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          phone: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database['public']['Enums']['cafe_member_role'];
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          cafe_id?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          phone?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database['public']['Enums']['cafe_member_role'];
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_invites_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_invites_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_members: {
        Row: {
          cafe_id: string;
          created_at: string;
          role: Database['public']['Enums']['cafe_member_role'];
          user_id: string;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          role: Database['public']['Enums']['cafe_member_role'];
          user_id: string;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          role?: Database['public']['Enums']['cafe_member_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cafe_members_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'cafe_members_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      cafes: {
        Row: {
          address_line: string;
          amenities: string[];
          app_bookings_approved_at: string | null;
          app_bookings_enabled: boolean;
          app_notice_minutes: number;
          area_id: string;
          created_at: string;
          description: string;
          first_published_at: string | null;
          id: string;
          lat: number;
          lng: number;
          maps_url: string | null;
          name: string;
          no_show_grace_minutes: number;
          slug: string;
          status: Database['public']['Enums']['cafe_status'];
          suspended_at: string | null;
          updated_at: string;
          whatsapp: string | null;
        };
        Insert: {
          address_line: string;
          amenities?: string[];
          app_bookings_approved_at?: string | null;
          app_bookings_enabled?: boolean;
          app_notice_minutes?: number;
          area_id: string;
          created_at?: string;
          description?: string;
          first_published_at?: string | null;
          id?: string;
          lat: number;
          lng: number;
          maps_url?: string | null;
          name: string;
          no_show_grace_minutes?: number;
          slug: string;
          status?: Database['public']['Enums']['cafe_status'];
          suspended_at?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Update: {
          address_line?: string;
          amenities?: string[];
          app_bookings_approved_at?: string | null;
          app_bookings_enabled?: boolean;
          app_notice_minutes?: number;
          area_id?: string;
          created_at?: string;
          description?: string;
          first_published_at?: string | null;
          id?: string;
          lat?: number;
          lng?: number;
          maps_url?: string | null;
          name?: string;
          no_show_grace_minutes?: number;
          slug?: string;
          status?: Database['public']['Enums']['cafe_status'];
          suspended_at?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'cafes_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
        ];
      };
      cities: {
        Row: {
          created_at: string;
          id: string;
          is_live: boolean;
          lat: number | null;
          lng: number | null;
          name: string;
          slug: string;
          state: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_live?: boolean;
          lat?: number | null;
          lng?: number | null;
          name: string;
          slug: string;
          state: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_live?: boolean;
          lat?: number | null;
          lng?: number | null;
          name?: string;
          slug?: string;
          state?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      games: {
        Row: {
          id: string;
          kinds: Database['public']['Enums']['station_kind'][];
          name: string;
          slug: string;
        };
        Insert: {
          id?: string;
          kinds?: Database['public']['Enums']['station_kind'][];
          name: string;
          slug: string;
        };
        Update: {
          id?: string;
          kinds?: Database['public']['Enums']['station_kind'][];
          name?: string;
          slug?: string;
        };
        Relationships: [];
      };
      partner_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_role: string;
          cafe_id: string | null;
          created_at: string;
          details: Json;
          id: string;
          subject_id: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_role: string;
          cafe_id?: string | null;
          created_at?: string;
          details?: Json;
          id?: string;
          subject_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_role?: string;
          cafe_id?: string | null;
          created_at?: string;
          details?: Json;
          id?: string;
          subject_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'partner_audit_log_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'partner_audit_log_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      partner_terms_acceptances: {
        Row: {
          accepted_at: string;
          cafe_id: string;
          id: string;
          terms_version: string;
          user_id: string | null;
        };
        Insert: {
          accepted_at?: string;
          cafe_id: string;
          id?: string;
          terms_version: string;
          user_id?: string | null;
        };
        Update: {
          accepted_at?: string;
          cafe_id?: string;
          id?: string;
          terms_version?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'partner_terms_acceptances_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'partner_terms_acceptances_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_operators: {
        Row: {
          created_at: string;
          phone: string;
        };
        Insert: {
          created_at?: string;
          phone: string;
        };
        Update: {
          created_at?: string;
          phone?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          home_city_id: string | null;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          display_name?: string | null;
          home_city_id?: string | null;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          home_city_id?: string | null;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_home_city_id_fkey';
            columns: ['home_city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      promotions: {
        Row: {
          body: string;
          cafe_id: string | null;
          city_id: string | null;
          created_at: string;
          cta_label: string | null;
          cta_url: string | null;
          ends_at: string | null;
          id: string;
          image_url: string | null;
          is_featured: boolean;
          is_published: boolean;
          slug: string;
          starts_at: string;
          summary: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          body?: string;
          cafe_id?: string | null;
          city_id?: string | null;
          created_at?: string;
          cta_label?: string | null;
          cta_url?: string | null;
          ends_at?: string | null;
          id?: string;
          image_url?: string | null;
          is_featured?: boolean;
          is_published?: boolean;
          slug: string;
          starts_at: string;
          summary: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          body?: string;
          cafe_id?: string | null;
          city_id?: string | null;
          created_at?: string;
          cta_label?: string | null;
          cta_url?: string | null;
          ends_at?: string | null;
          id?: string;
          image_url?: string | null;
          is_featured?: boolean;
          is_published?: boolean;
          slug?: string;
          starts_at?: string;
          summary?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'promotions_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'promotions_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'promotions_city_id_fkey';
            columns: ['city_id'];
            isOneToOne: false;
            referencedRelation: 'cities';
            referencedColumns: ['id'];
          },
        ];
      };
      station_tiers: {
        Row: {
          cafe_id: string;
          created_at: string;
          description: string | null;
          group_rates_paise: number[];
          hourly_rate_paise: number;
          id: string;
          kind: Database['public']['Enums']['station_kind'];
          name: string;
          sort_order: number;
          specs: Json;
          updated_at: string;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          description?: string | null;
          group_rates_paise?: number[];
          hourly_rate_paise: number;
          id?: string;
          kind: Database['public']['Enums']['station_kind'];
          name: string;
          sort_order?: number;
          specs?: Json;
          updated_at?: string;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          description?: string | null;
          group_rates_paise?: number[];
          hourly_rate_paise?: number;
          id?: string;
          kind?: Database['public']['Enums']['station_kind'];
          name?: string;
          sort_order?: number;
          specs?: Json;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'station_tiers_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'station_tiers_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
        ];
      };
      stations: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          is_app_bookable: boolean;
          label: string;
          tier_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_app_bookable?: boolean;
          label: string;
          tier_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_app_bookable?: boolean;
          label?: string;
          tier_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'stations_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'station_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      booking_details: {
        Row: {
          cafe_id: string | null;
          cafe_name: string | null;
          cafe_slug: string | null;
          created_at: string | null;
          ends_at: string | null;
          group_rates_paise: number[] | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          lock_fee_paise: number | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Insert: {
          cafe_id?: string | null;
          cafe_name?: string | null;
          cafe_slug?: string | null;
          created_at?: string | null;
          ends_at?: string | null;
          group_rates_paise?: number[] | null;
          hold_expires_at?: string | null;
          hourly_rate_paise?: number | null;
          id?: string | null;
          lock_fee_paise?: number | null;
          player_count?: number | null;
          seat_count?: number | null;
          seats?: never;
          source?: Database['public']['Enums']['booking_source'] | null;
          starts_at?: string | null;
          status?: Database['public']['Enums']['booking_status'] | null;
          tier_id?: string | null;
          tier_kind?: Database['public']['Enums']['station_kind'] | null;
          tier_name?: string | null;
          total_paise?: number | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          cafe_id?: string | null;
          cafe_name?: string | null;
          cafe_slug?: string | null;
          created_at?: string | null;
          ends_at?: string | null;
          group_rates_paise?: number[] | null;
          hold_expires_at?: string | null;
          hourly_rate_paise?: number | null;
          id?: string | null;
          lock_fee_paise?: number | null;
          player_count?: number | null;
          seat_count?: number | null;
          seats?: never;
          source?: Database['public']['Enums']['booking_source'] | null;
          starts_at?: string | null;
          status?: Database['public']['Enums']['booking_status'] | null;
          tier_id?: string | null;
          tier_kind?: Database['public']['Enums']['station_kind'] | null;
          tier_name?: string | null;
          total_paise?: number | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'station_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
      cafe_cards: {
        Row: {
          area_name: string | null;
          area_slug: string | null;
          city_name: string | null;
          city_slug: string | null;
          cover_image_url: string | null;
          from_hourly_rate_paise: number | null;
          id: string | null;
          kinds: Database['public']['Enums']['station_kind'][] | null;
          name: string | null;
          slug: string | null;
          station_count: number | null;
          status: Database['public']['Enums']['cafe_status'] | null;
        };
        Relationships: [];
      };
      my_booking_details: {
        Row: {
          cafe_cancel_reason: string | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cafe_slug: string | null;
          created_at: string | null;
          ends_at: string | null;
          group_rates_paise: number[] | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          lock_fee_paise: number | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'station_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
      partner_booking_details: {
        Row: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        Insert: {
          acknowledged_at?: string | null;
          block_kind?: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id?: string | null;
          cafe_name?: string | null;
          cancel_reason?: string | null;
          checked_in_at?: string | null;
          closed_at?: string | null;
          created_at?: string | null;
          ends_at?: string | null;
          hold_expires_at?: string | null;
          hourly_rate_paise?: number | null;
          id?: string | null;
          no_show_grace_minutes?: number | null;
          note?: string | null;
          player_count?: number | null;
          seat_count?: number | null;
          seats?: never;
          source?: Database['public']['Enums']['booking_source'] | null;
          starts_at?: string | null;
          status?: Database['public']['Enums']['booking_status'] | null;
          tier_id?: string | null;
          tier_kind?: Database['public']['Enums']['station_kind'] | null;
          tier_name?: string | null;
          total_paise?: number | null;
        };
        Update: {
          acknowledged_at?: string | null;
          block_kind?: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id?: string | null;
          cafe_name?: string | null;
          cancel_reason?: string | null;
          checked_in_at?: string | null;
          closed_at?: string | null;
          created_at?: string | null;
          ends_at?: string | null;
          hold_expires_at?: string | null;
          hourly_rate_paise?: number | null;
          id?: string | null;
          no_show_grace_minutes?: number | null;
          note?: string | null;
          player_count?: number | null;
          seat_count?: number | null;
          seats?: never;
          source?: Database['public']['Enums']['booking_source'] | null;
          starts_at?: string | null;
          status?: Database['public']['Enums']['booking_status'] | null;
          tier_id?: string | null;
          tier_kind?: Database['public']['Enums']['station_kind'] | null;
          tier_name?: string | null;
          total_paise?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafe_cards';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_cafe_id_fkey';
            columns: ['cafe_id'];
            isOneToOne: false;
            referencedRelation: 'cafes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bookings_tier_id_fkey';
            columns: ['tier_id'];
            isOneToOne: false;
            referencedRelation: 'station_tiers';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      accept_cafe_invites: {
        Args: never;
        Returns: {
          cafe_id: string;
          role: Database['public']['Enums']['cafe_member_role'];
        }[];
      };
      accept_partner_terms: {
        Args: { p_cafe_id: string; p_terms_version: string };
        Returns: undefined;
      };
      acknowledge_bookings: {
        Args: { p_booking_ids: string[]; p_cafe_id: string };
        Returns: number;
      };
      add_cafe_closure: {
        Args: {
          p_cafe_id: string;
          p_ends_at: string;
          p_note?: string;
          p_starts_at: string;
        };
        Returns: string;
      };
      add_cafe_image: {
        Args: { p_alt: string; p_cafe_id: string; p_url: string };
        Returns: string;
      };
      add_stations: {
        Args: { p_labels: string[]; p_tier_id: string };
        Returns: string[];
      };
      cafe_cancel_booking: {
        Args: { p_booking_id: string; p_reason?: string };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cafe_is_open_during: {
        Args: { p_cafe_id: string; p_ends: string; p_starts: string };
        Returns: boolean;
      };
      cafe_open_window: {
        Args: { p_cafe_id: string; p_day: string };
        Returns: unknown;
      };
      cafe_role: { Args: { p_cafe_id: string }; Returns: string };
      can_write_cafe_image: { Args: { p_name: string }; Returns: boolean };
      cancel_booking: {
        Args: { p_booking_id: string };
        Returns: {
          cafe_id: string | null;
          cafe_name: string | null;
          cafe_slug: string | null;
          created_at: string | null;
          ends_at: string | null;
          group_rates_paise: number[] | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          lock_fee_paise: number | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      check_cafe_basics: {
        Args: {
          p_address_line: string;
          p_area_id: string;
          p_lat: number;
          p_lng: number;
          p_name: string;
        };
        Returns: undefined;
      };
      check_in_booking: {
        Args: { p_booking_id: string };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      complete_booking: {
        Args: { p_booking_id: string };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_booking: {
        Args: { p_booking_id: string };
        Returns: {
          cafe_id: string | null;
          cafe_name: string | null;
          cafe_slug: string | null;
          created_at: string | null;
          ends_at: string | null;
          group_rates_paise: number[] | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          lock_fee_paise: number | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_booking: {
        Args: {
          p_cafe_id: string;
          p_duration_minutes: number;
          p_player_count?: number;
          p_seat_count: number;
          p_starts_at: string;
          p_tier_id: string;
        };
        Returns: {
          cafe_id: string | null;
          cafe_name: string | null;
          cafe_slug: string | null;
          created_at: string | null;
          ends_at: string | null;
          group_rates_paise: number[] | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          lock_fee_paise: number | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
          updated_at: string | null;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_counter_block: {
        Args: {
          p_cafe_id: string;
          p_duration_minutes: number;
          p_kind: Database['public']['Enums']['booking_block_kind'];
          p_note?: string;
          p_seat_count?: number;
          p_starts_at?: string;
          p_station_ids?: string[];
          p_tier_id: string;
        };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      delete_my_account: { Args: never; Returns: undefined };
      delete_station: { Args: { p_station_id: string }; Returns: undefined };
      delete_station_tier: { Args: { p_tier_id: string }; Returns: undefined };
      expire_holds: { Args: never; Returns: number };
      extend_counter_block: {
        Args: { p_booking_id: string; p_minutes: number };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      get_availability: {
        Args: {
          p_day: string;
          p_duration_minutes?: number;
          p_step_minutes?: number;
          p_tier_id: string;
        };
        Returns: {
          free_seats: number;
          starts_at: string;
        }[];
      };
      has_phone_number: { Args: { p_text: string }; Returns: boolean };
      invite_cafe_member: {
        Args: {
          p_cafe_id: string;
          p_phone: string;
          p_role: Database['public']['Enums']['cafe_member_role'];
        };
        Returns: string;
      };
      is_otp_session: { Args: never; Returns: boolean };
      is_platform_operator: { Args: never; Returns: boolean };
      mark_no_show: {
        Args: { p_booking_id: string };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      move_booking_seat: {
        Args: {
          p_booking_id: string;
          p_from_station_id: string;
          p_to_station_id: string;
        };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        };
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      operator_approve_app_bookings: {
        Args: { p_approved: boolean; p_cafe_id: string };
        Returns: undefined;
      };
      operator_booker_phone: { Args: { p_booking_id: string }; Returns: string };
      operator_cafe_cancellations: {
        Args: { p_since_hours?: number };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      operator_create_cafe: {
        Args: {
          p_address_line: string;
          p_area_id: string;
          p_lat: number;
          p_lng: number;
          p_name: string;
          p_slug: string;
        };
        Returns: string;
      };
      operator_set_cafe_slug: {
        Args: { p_cafe_id: string; p_slug: string };
        Returns: undefined;
      };
      operator_suspend_cafe: {
        Args: { p_cafe_id: string; p_suspended: boolean };
        Returns: undefined;
      };
      operator_unacknowledged_bookings: {
        Args: { p_older_than_minutes?: number };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      partner_audit: {
        Args: {
          p_action: string;
          p_actor_role: string;
          p_cafe_id: string;
          p_details: Json;
          p_subject_id: string;
        };
        Returns: undefined;
      };
      partner_bookings: {
        Args: { p_cafe_id: string; p_from: string; p_to: string };
        Returns: {
          acknowledged_at: string | null;
          block_kind: Database['public']['Enums']['booking_block_kind'] | null;
          cafe_id: string | null;
          cafe_name: string | null;
          cancel_reason: string | null;
          checked_in_at: string | null;
          closed_at: string | null;
          created_at: string | null;
          ends_at: string | null;
          hold_expires_at: string | null;
          hourly_rate_paise: number | null;
          id: string | null;
          no_show_grace_minutes: number | null;
          note: string | null;
          player_count: number | null;
          seat_count: number | null;
          seats: Json | null;
          source: Database['public']['Enums']['booking_source'] | null;
          starts_at: string | null;
          status: Database['public']['Enums']['booking_status'] | null;
          tier_id: string | null;
          tier_kind: Database['public']['Enums']['station_kind'] | null;
          tier_name: string | null;
          total_paise: number | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'partner_booking_details';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      partner_cafe: { Args: { p_cafe_id: string }; Returns: Json };
      partner_cafe_invites: {
        Args: { p_cafe_id: string };
        Returns: {
          expires_at: string;
          invite_id: string;
          invited_at: string;
          phone: string;
          role: Database['public']['Enums']['cafe_member_role'];
        }[];
      };
      partner_cafe_members: {
        Args: { p_cafe_id: string };
        Returns: {
          display_name: string;
          is_self: boolean;
          joined_at: string;
          phone_last4: string;
          role: Database['public']['Enums']['cafe_member_role'];
          user_id: string;
        }[];
      };
      partner_cafes: {
        Args: never;
        Returns: {
          app_bookings_enabled: boolean;
          area_name: string;
          cafe_id: string;
          name: string;
          role: string;
          slug: string;
          status: Database['public']['Enums']['cafe_status'];
          unacknowledged_count: number;
        }[];
      };
      remove_cafe_closure: {
        Args: { p_closure_id: string };
        Returns: undefined;
      };
      remove_cafe_image: { Args: { p_image_id: string }; Returns: string };
      remove_cafe_member: {
        Args: { p_cafe_id: string; p_user_id: string };
        Returns: undefined;
      };
      reorder_cafe_images: {
        Args: { p_cafe_id: string; p_image_ids: string[] };
        Returns: undefined;
      };
      require_cafe_role: {
        Args: { p_allowed: string[]; p_cafe_id: string };
        Returns: string;
      };
      revoke_cafe_invite: { Args: { p_invite_id: string }; Returns: undefined };
      save_station_tier: {
        Args: {
          p_cafe_id: string;
          p_description?: string;
          p_group_rates_paise: number[];
          p_hourly_rate_paise: number;
          p_kind: Database['public']['Enums']['station_kind'];
          p_name: string;
          p_sort_order: number;
          p_specs: Json;
          p_tier_id?: string;
        };
        Returns: string;
      };
      set_app_booking_rules: {
        Args: {
          p_cafe_id: string;
          p_no_show_grace_minutes: number;
          p_notice_minutes: number;
        };
        Returns: undefined;
      };
      set_app_bookings: {
        Args: { p_cafe_id: string; p_enabled: boolean };
        Returns: undefined;
      };
      set_cafe_games: {
        Args: { p_cafe_id: string; p_game_ids: string[] };
        Returns: undefined;
      };
      set_cafe_hours: {
        Args: { p_cafe_id: string; p_hours: Json };
        Returns: undefined;
      };
      set_cafe_member_role: {
        Args: {
          p_cafe_id: string;
          p_role: Database['public']['Enums']['cafe_member_role'];
          p_user_id: string;
        };
        Returns: undefined;
      };
      set_cafe_status: {
        Args: {
          p_cafe_id: string;
          p_status: Database['public']['Enums']['cafe_status'];
        };
        Returns: undefined;
      };
      set_station_active: {
        Args: { p_is_active: boolean; p_station_id: string };
        Returns: undefined;
      };
      settle_finished_bookings: { Args: never; Returns: number };
      update_cafe_details: {
        Args: {
          p_address_line: string;
          p_amenities: string[];
          p_area_id: string;
          p_cafe_id: string;
          p_description: string;
          p_lat: number;
          p_lng: number;
          p_maps_url?: string;
          p_name: string;
          p_whatsapp?: string;
        };
        Returns: undefined;
      };
      update_station: {
        Args: {
          p_is_app_bookable: boolean;
          p_label: string;
          p_station_id: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      booking_block_kind: 'walk_in' | 'phone' | 'other_app' | 'maintenance' | 'event' | 'other';
      booking_source: 'app' | 'counter';
      booking_status: 'held' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'no_show';
      cafe_member_role: 'owner' | 'staff';
      cafe_status: 'draft' | 'live' | 'paused';
      station_kind: 'pc' | 'ps5' | 'xbox' | 'switch' | 'vr' | 'sim_racing' | 'other';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      booking_block_kind: ['walk_in', 'phone', 'other_app', 'maintenance', 'event', 'other'],
      booking_source: ['app', 'counter'],
      booking_status: ['held', 'confirmed', 'cancelled', 'expired', 'completed', 'no_show'],
      cafe_member_role: ['owner', 'staff'],
      cafe_status: ['draft', 'live', 'paused'],
      station_kind: ['pc', 'ps5', 'xbox', 'switch', 'vr', 'sim_racing', 'other'],
    },
  },
} as const;
