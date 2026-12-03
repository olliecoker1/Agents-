/**
 * Types for the schema in supabase/migrations/001_init.sql.
 * Regenerate after schema changes with:
 *   npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts
 */

export type LeadStatus = "new" | "contacted" | "replied" | "booked" | "lost" | "opted_out";
export type MessageDirection = "inbound" | "outbound";
export type MessageChannel = "sms" | "whatsapp" | "web";
export type DeliveryStatus = "received" | "queued" | "sent" | "delivered" | "failed" | "mocked";
export type FollowUpStatus = "pending" | "processing" | "sent" | "skipped" | "failed";

export type Database = {
  public: {
    Tables: {
      businesses: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          owner_name: string;
          phone: string;
          cal_booking_url: string;
          twilio_from_number: string | null;
          cal_webhook_secret: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          owner_name: string;
          phone: string;
          cal_booking_url: string;
          twilio_from_number?: string | null;
          cal_webhook_secret?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["businesses"]["Insert"]>;
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          business_id: string;
          full_name: string;
          phone: string;
          postcode: string;
          job_description: string;
          status: LeadStatus;
          qualification_summary: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          full_name: string;
          phone: string;
          postcode: string;
          job_description: string;
          status?: LeadStatus;
          qualification_summary?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["leads"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "leads_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          lead_id: string;
          direction: MessageDirection;
          channel: MessageChannel;
          body: string;
          provider_message_id: string | null;
          delivery_status: DeliveryStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          direction: MessageDirection;
          channel: MessageChannel;
          body: string;
          provider_message_id?: string | null;
          delivery_status?: DeliveryStatus;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["messages"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      follow_ups: {
        Row: {
          id: string;
          lead_id: string;
          step_number: number;
          scheduled_for: string;
          sent_at: string | null;
          status: FollowUpStatus;
          attempts: number;
          claimed_at: string | null;
          last_error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          step_number: number;
          scheduled_for: string;
          sent_at?: string | null;
          status?: FollowUpStatus;
          attempts?: number;
          claimed_at?: string | null;
          last_error?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["follow_ups"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "follow_ups_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      claim_due_follow_ups: {
        Args: { p_limit?: number };
        Returns: Database["public"]["Tables"]["follow_ups"]["Row"][];
      };
      dashboard_stats: {
        Args: { p_business_id: string };
        Returns: { total_leads: number; booked_calls: number; follow_ups_queued: number }[];
      };
      owns_business: { Args: { p_business_id: string }; Returns: boolean };
      owns_lead: { Args: { p_lead_id: string }; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicTables = Database["public"]["Tables"];
export type Business = PublicTables["businesses"]["Row"];
export type Lead = PublicTables["leads"]["Row"];
export type Message = PublicTables["messages"]["Row"];
export type FollowUp = PublicTables["follow_ups"]["Row"];
