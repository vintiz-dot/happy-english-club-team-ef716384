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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      admin_auth_challenges: {
        Row: {
          challenge: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          purpose: string
          user_id: string
        }
        Insert: {
          challenge: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          purpose: string
          user_id: string
        }
        Update: {
          challenge?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_passcodes: {
        Row: {
          failed_attempts: number
          locked_until: string | null
          passcode_hash: string
          updated_at: string
          user_id: string
        }
        Insert: {
          failed_attempts?: number
          locked_until?: string | null
          passcode_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          failed_attempts?: number
          locked_until?: string | null
          passcode_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_passkeys: {
        Row: {
          created_at: string
          credential_id: string
          device_label: string
          id: string
          last_used_at: string | null
          public_key_alg: number
          public_key_spki: string
          sign_count: number
          user_id: string
        }
        Insert: {
          created_at?: string
          credential_id: string
          device_label: string
          id?: string
          last_used_at?: string | null
          public_key_alg: number
          public_key_spki: string
          sign_count?: number
          user_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          device_label?: string
          id?: string
          last_used_at?: string | null
          public_key_alg?: number
          public_key_spki?: string
          sign_count?: number
          user_id?: string
        }
        Relationships: []
      }
      admin_unlock_sessions: {
        Row: {
          client_ip: string | null
          created_at: string
          expires_at: string
          id: string
          method: string
          revoked_at: string | null
          token_hash: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          client_ip?: string | null
          created_at?: string
          expires_at: string
          id?: string
          method: string
          revoked_at?: string | null
          token_hash: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          client_ip?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          method?: string
          revoked_at?: string | null
          token_hash?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ai_actions: {
        Row: {
          created_at: string
          created_by: string
          effects: Json
          id: string
          instruction: string
          plan: Json
          proposal_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string | null
          summary: Json
          undone_at: string | null
          undone_by: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          effects: Json
          id?: string
          instruction: string
          plan: Json
          proposal_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string | null
          summary: Json
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          effects?: Json
          id?: string
          instruction?: string
          plan?: Json
          proposal_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string | null
          summary?: Json
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: []
      }
      announcement_dismissals: {
        Row: {
          announcement_id: string
          dismissed_at: string
          id: string
          user_id: string
        }
        Insert: {
          announcement_id: string
          dismissed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          dismissed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_dismissals_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "site_announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      archived_leaderboards: {
        Row: {
          archived_at: string
          archived_by: string | null
          class_id: string
          homework_points: number
          id: string
          month: string
          participation_points: number
          rank: number | null
          student_id: string
          total_points: number
        }
        Insert: {
          archived_at?: string
          archived_by?: string | null
          class_id: string
          homework_points?: number
          id?: string
          month: string
          participation_points?: number
          rank?: number | null
          student_id: string
          total_points?: number
        }
        Update: {
          archived_at?: string
          archived_by?: string | null
          class_id?: string
          homework_points?: number
          id?: string
          month?: string
          participation_points?: number
          rank?: number | null
          student_id?: string
          total_points?: number
        }
        Relationships: [
          {
            foreignKeyName: "archived_leaderboards_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "archived_leaderboards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          created_at: string
          id: string
          marked_at: string
          marked_by: string | null
          notes: string | null
          session_id: string
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          marked_at?: string
          marked_by?: string | null
          notes?: string | null
          session_id: string
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          marked_at?: string
          marked_by?: string | null
          notes?: string | null
          session_id?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_restore_2026_07: {
        Row: {
          attendance_id: string
          old_status: string
          old_updated_at: string
          restored_at: string
          session_id: string
          student_id: string
        }
        Insert: {
          attendance_id: string
          old_status: string
          old_updated_at: string
          restored_at?: string
          session_id: string
          student_id: string
        }
        Update: {
          attendance_id?: string
          old_status?: string
          old_updated_at?: string
          restored_at?: string
          session_id?: string
          student_id?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          changed_fields: string[] | null
          client_ip: string | null
          diff: Json | null
          entity: string
          entity_id: string | null
          id: string
          occurred_at: string
          operation: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          changed_fields?: string[] | null
          client_ip?: string | null
          diff?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          occurred_at?: string
          operation?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          changed_fields?: string[] | null
          client_ip?: string | null
          diff?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          occurred_at?: string
          operation?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      avatars: {
        Row: {
          created_at: string
          display_order: number
          id: string
          image_url: string
          is_active: boolean
          is_premium: boolean
          name: string
        }
        Insert: {
          created_at?: string
          display_order: number
          id?: string
          image_url: string
          is_active?: boolean
          is_premium?: boolean
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          image_url?: string
          is_active?: boolean
          is_premium?: boolean
          name?: string
        }
        Relationships: []
      }
      bank_info: {
        Row: {
          account_name: string
          account_number: string
          bank_name: string
          created_at: string
          id: number
          org_address: string | null
          org_name: string | null
          updated_at: string
          vietqr_storage_key: string | null
        }
        Insert: {
          account_name?: string
          account_number?: string
          bank_name?: string
          created_at?: string
          id?: number
          org_address?: string | null
          org_name?: string | null
          updated_at?: string
          vietqr_storage_key?: string | null
        }
        Update: {
          account_name?: string
          account_number?: string
          bank_name?: string
          created_at?: string
          id?: number
          org_address?: string | null
          org_name?: string | null
          updated_at?: string
          vietqr_storage_key?: string | null
        }
        Relationships: []
      }
      cefr_assessments: {
        Row: {
          assessed_at: string
          class_id: string | null
          confidence: number | null
          created_at: string
          created_by: string | null
          evidence: string | null
          id: string
          level: string
          level_score: number
          source: string
          source_id: string | null
          student_id: string
          sub_scores: Json | null
        }
        Insert: {
          assessed_at?: string
          class_id?: string | null
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          level: string
          level_score: number
          source?: string
          source_id?: string | null
          student_id: string
          sub_scores?: Json | null
        }
        Update: {
          assessed_at?: string
          class_id?: string | null
          confidence?: number | null
          created_at?: string
          created_by?: string | null
          evidence?: string | null
          id?: string
          level?: string
          level_score?: number
          source?: string
          source_id?: string | null
          student_id?: string
          sub_scores?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "cefr_assessments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cefr_assessments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      cefr_defense_tests: {
        Row: {
          claim_id: string
          class_id: string | null
          created_at: string
          created_by: string | null
          current_stage: number
          id: string
          responses: Json
          result: Json | null
          stages: Json
          status: string
          student_id: string
          target_level: string
          updated_at: string
        }
        Insert: {
          claim_id: string
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          current_stage?: number
          id?: string
          responses?: Json
          result?: Json | null
          stages?: Json
          status?: string
          student_id: string
          target_level: string
          updated_at?: string
        }
        Update: {
          claim_id?: string
          class_id?: string | null
          created_at?: string
          created_by?: string | null
          current_stage?: number
          id?: string
          responses?: Json
          result?: Json | null
          stages?: Json
          status?: string
          student_id?: string
          target_level?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cefr_defense_tests_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "cefr_level_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cefr_defense_tests_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cefr_defense_tests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      cefr_level_claims: {
        Row: {
          case_summary?: Json | null
          defense_note?: string | null
          defense_open?: boolean
          defense_opened_at?: string | null
          defense_opened_by?: string | null
          portfolio?: Json | null
          claimed_level: string
          class_id: string | null
          created_at: string
          evidence: Json | null
          evidence_checked_at: string | null
          id: string
          set_by: string
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          case_summary?: Json | null
          defense_note?: string | null
          defense_open?: boolean
          defense_opened_at?: string | null
          defense_opened_by?: string | null
          portfolio?: Json | null
          claimed_level: string
          class_id?: string | null
          created_at?: string
          evidence?: Json | null
          evidence_checked_at?: string | null
          id?: string
          set_by: string
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          case_summary?: Json | null
          defense_note?: string | null
          defense_open?: boolean
          defense_opened_at?: string | null
          defense_opened_by?: string | null
          portfolio?: Json | null
          claimed_level?: string
          class_id?: string | null
          created_at?: string
          evidence?: Json | null
          evidence_checked_at?: string | null
          id?: string
          set_by?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cefr_level_claims_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cefr_level_claims_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      class_monitors: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          class_id: string
          id: string
          student_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          class_id: string
          id?: string
          student_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          class_id?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_monitors_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_monitors_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      class_overhead_allocations: {
        Row: {
          class_id: string
          class_name: string
          frozen_at: string
          month: string
          pool_vnd: number
          sessions_count: number
          share_vnd: number
        }
        Insert: {
          class_id: string
          class_name: string
          frozen_at?: string
          month: string
          pool_vnd: number
          sessions_count: number
          share_vnd: number
        }
        Update: {
          class_id?: string
          class_name?: string
          frozen_at?: string
          month?: string
          pool_vnd?: number
          sessions_count?: number
          share_vnd?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_overhead_allocations_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_overhead_lines: {
        Row: {
          allocation_mode: string
          category: string
          class_id: string
          class_name: string
          cost_vnd: number
          expenditure_id: string
          frozen_at: string
          memo: string | null
          month: string
          share_vnd: number
        }
        Insert: {
          allocation_mode: string
          category: string
          class_id: string
          class_name: string
          cost_vnd: number
          expenditure_id: string
          frozen_at?: string
          memo?: string | null
          month: string
          share_vnd: number
        }
        Update: {
          allocation_mode?: string
          category?: string
          class_id?: string
          class_name?: string
          cost_vnd?: number
          expenditure_id?: string
          frozen_at?: string
          memo?: string | null
          month?: string
          share_vnd?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_overhead_lines_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_schedule_versions: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          default_session_length_minutes: number | null
          effective_from: string
          id: string
          note: string | null
          weekly_slots: Json
        }
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          default_session_length_minutes?: number | null
          effective_from: string
          id?: string
          note?: string | null
          weekly_slots?: Json
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          default_session_length_minutes?: number | null
          effective_from?: string
          id?: string
          note?: string | null
          weekly_slots?: Json
        }
        Relationships: [
          {
            foreignKeyName: "class_schedule_versions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_speaker_aliases: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          id: string
          speaker_label: string
          student_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          speaker_label: string
          student_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          speaker_label?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_speaker_aliases_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_speaker_aliases_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      class_transcripts: {
        Row: {
          analysis: Json | null
          analyzed_at: string | null
          audio_duration_seconds: number | null
          audio_mime_type: string | null
          audio_storage_path: string | null
          class_id: string
          created_at: string
          error_message: string | null
          id: string
          lesson_context: string | null
          processing_stage: string | null
          processing_started_at: string | null
          raw_text: string
          session_id: string | null
          source_format: string
          status: string
          summary: string | null
          title: string | null
          title_covered: boolean | null
          title_evidence: Json
          title_note: string | null
          transcript_date: string
          uploaded_by: string
        }
        Insert: {
          analysis?: Json | null
          analyzed_at?: string | null
          audio_duration_seconds?: number | null
          audio_mime_type?: string | null
          audio_storage_path?: string | null
          class_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          lesson_context?: string | null
          processing_stage?: string | null
          processing_started_at?: string | null
          raw_text: string
          session_id?: string | null
          source_format?: string
          status?: string
          summary?: string | null
          title?: string | null
          title_covered?: boolean | null
          title_evidence?: Json
          title_note?: string | null
          transcript_date?: string
          uploaded_by: string
        }
        Update: {
          analysis?: Json | null
          analyzed_at?: string | null
          audio_duration_seconds?: number | null
          audio_mime_type?: string | null
          audio_storage_path?: string | null
          class_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          lesson_context?: string | null
          processing_stage?: string | null
          processing_started_at?: string | null
          raw_text?: string
          session_id?: string | null
          source_format?: string
          status?: string
          summary?: string | null
          title?: string | null
          title_covered?: boolean | null
          title_evidence?: Json
          title_note?: string | null
          transcript_date?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_transcripts_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_transcripts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          age_range: string | null
          allow_teacher_override: boolean
          class_notes: string | null
          created_at: string
          created_by: string | null
          curriculum: string | null
          default_session_length_minutes: number
          default_teacher_id: string | null
          description: string | null
          economy_mode: boolean
          id: string
          is_active: boolean
          leaderboard_style: string
          max_students: number | null
          name: string
          points_to_cash_rate: number
          schedule_template: Json
          session_rate_vnd: number
          teacher_lock_window_hours: number
          typical_start_times: Json | null
          updated_at: string
          updated_by: string | null
          visibility_settings: Json | null
        }
        Insert: {
          age_range?: string | null
          allow_teacher_override?: boolean
          class_notes?: string | null
          created_at?: string
          created_by?: string | null
          curriculum?: string | null
          default_session_length_minutes?: number
          default_teacher_id?: string | null
          description?: string | null
          economy_mode?: boolean
          id?: string
          is_active?: boolean
          leaderboard_style?: string
          max_students?: number | null
          name: string
          points_to_cash_rate?: number
          schedule_template?: Json
          session_rate_vnd?: number
          teacher_lock_window_hours?: number
          typical_start_times?: Json | null
          updated_at?: string
          updated_by?: string | null
          visibility_settings?: Json | null
        }
        Update: {
          age_range?: string | null
          allow_teacher_override?: boolean
          class_notes?: string | null
          created_at?: string
          created_by?: string | null
          curriculum?: string | null
          default_session_length_minutes?: number
          default_teacher_id?: string | null
          description?: string | null
          economy_mode?: boolean
          id?: string
          is_active?: boolean
          leaderboard_style?: string
          max_students?: number | null
          name?: string
          points_to_cash_rate?: number
          schedule_template?: Json
          session_rate_vnd?: number
          teacher_lock_window_hours?: number
          typical_start_times?: Json | null
          updated_at?: string
          updated_by?: string | null
          visibility_settings?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_default_teacher_id_fkey"
            columns: ["default_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_quests: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
          points: number
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          points?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          points?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_login_rewards: {
        Row: {
          created_at: string | null
          id: string
          reward_date: string
          student_id: string
          xp_awarded: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          reward_date: string
          student_id: string
          xp_awarded?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          reward_date?: string
          student_id?: string
          xp_awarded?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_login_rewards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_access: {
        Row: {
          enabled: boolean
          id: boolean
          password_set_at: string | null
          password_set_by: string | null
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          id?: boolean
          password_set_at?: string | null
          password_set_by?: string | null
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          id?: boolean
          password_set_at?: string | null
          password_set_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      discount_assignments: {
        Row: {
          created_at: string
          created_by: string | null
          discount_def_id: string
          effective_from: string
          effective_to: string | null
          id: string
          note: string | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          discount_def_id: string
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          discount_def_id?: string
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "discount_assignments_discount_def_id_fkey"
            columns: ["discount_def_id"]
            isOneToOne: false
            referencedRelation: "discount_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      discount_definitions: {
        Row: {
          amortize_yearly: boolean
          cadence: Database["public"]["Enums"]["discount_cadence"]
          created_at: string
          created_by: string | null
          end_month: string | null
          id: string
          is_active: boolean
          name: string
          start_month: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at: string
          updated_by: string | null
          value: number
        }
        Insert: {
          amortize_yearly?: boolean
          cadence: Database["public"]["Enums"]["discount_cadence"]
          created_at?: string
          created_by?: string | null
          end_month?: string | null
          id?: string
          is_active?: boolean
          name: string
          start_month: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          amortize_yearly?: boolean
          cadence?: Database["public"]["Enums"]["discount_cadence"]
          created_at?: string
          created_by?: string | null
          end_month?: string | null
          id?: string
          is_active?: boolean
          name?: string
          start_month?: string
          type?: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: []
      }
      early_submission_rewards: {
        Row: {
          awarded_at: string | null
          homework_id: string
          id: string
          point_transaction_id: string | null
          points_awarded: number
          reversed_at: string | null
          reversed_by: string | null
          student_id: string
          submission_id: string | null
        }
        Insert: {
          awarded_at?: string | null
          homework_id: string
          id?: string
          point_transaction_id?: string | null
          points_awarded?: number
          reversed_at?: string | null
          reversed_by?: string | null
          student_id: string
          submission_id?: string | null
        }
        Update: {
          awarded_at?: string | null
          homework_id?: string
          id?: string
          point_transaction_id?: string | null
          points_awarded?: number
          reversed_at?: string | null
          reversed_by?: string | null
          student_id?: string
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "early_submission_rewards_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "early_submission_rewards_point_transaction_id_fkey"
            columns: ["point_transaction_id"]
            isOneToOne: false
            referencedRelation: "point_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "early_submission_rewards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "early_submission_rewards_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "homework_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      economy_transactions: {
        Row: {
          cash_impact: number
          class_id: string
          created_at: string
          id: string
          note: string | null
          points_impact: number
          processed_by: string | null
          status: Database["public"]["Enums"]["economy_tx_status"]
          student_id: string
          type: Database["public"]["Enums"]["economy_tx_type"]
          updated_at: string
        }
        Insert: {
          cash_impact?: number
          class_id: string
          created_at?: string
          id?: string
          note?: string | null
          points_impact?: number
          processed_by?: string | null
          status?: Database["public"]["Enums"]["economy_tx_status"]
          student_id: string
          type: Database["public"]["Enums"]["economy_tx_type"]
          updated_at?: string
        }
        Update: {
          cash_impact?: number
          class_id?: string
          created_at?: string
          id?: string
          note?: string | null
          points_impact?: number
          processed_by?: string | null
          status?: Database["public"]["Enums"]["economy_tx_status"]
          student_id?: string
          type?: Database["public"]["Enums"]["economy_tx_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "economy_transactions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "economy_transactions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollment_requests: {
        Row: {
          class_id: string
          created_at: string
          id: string
          message: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          student_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          message?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          student_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          message?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollment_requests_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_requests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          allowed_days: number[] | null
          class_id: string
          created_at: string
          created_by: string | null
          discount_cadence:
            | Database["public"]["Enums"]["discount_cadence"]
            | null
          discount_type: Database["public"]["Enums"]["discount_type"] | null
          discount_value: number | null
          end_date: string | null
          id: string
          rate_override_vnd: number | null
          start_date: string
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allowed_days?: number[] | null
          class_id: string
          created_at?: string
          created_by?: string | null
          discount_cadence?:
            | Database["public"]["Enums"]["discount_cadence"]
            | null
          discount_type?: Database["public"]["Enums"]["discount_type"] | null
          discount_value?: number | null
          end_date?: string | null
          id?: string
          rate_override_vnd?: number | null
          start_date?: string
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allowed_days?: number[] | null
          class_id?: string
          created_at?: string
          created_by?: string | null
          discount_cadence?:
            | Database["public"]["Enums"]["discount_cadence"]
            | null
          discount_type?: Database["public"]["Enums"]["discount_type"] | null
          discount_value?: number | null
          end_date?: string | null
          id?: string
          rate_override_vnd?: number | null
          start_date?: string
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_reports: {
        Row: {
          class_id: string | null
          content_html: string | null
          created_at: string
          created_by: string | null
          exam_date: string | null
          file_name: string | null
          file_size: number | null
          file_storage_key: string | null
          id: string
          student_id: string
          title: string
          updated_at: string
        }
        Insert: {
          class_id?: string | null
          content_html?: string | null
          created_at?: string
          created_by?: string | null
          exam_date?: string | null
          file_name?: string | null
          file_size?: number | null
          file_storage_key?: string | null
          id?: string
          student_id: string
          title: string
          updated_at?: string
        }
        Update: {
          class_id?: string | null
          content_html?: string | null
          created_at?: string
          created_by?: string | null
          exam_date?: string | null
          file_name?: string | null
          file_size?: number | null
          file_storage_key?: string | null
          id?: string
          student_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_reports_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_reports_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      expenditures: {
        Row: {
          allocation_assistant_id: string | null
          allocation_class_id: string | null
          allocation_mode: string
          allocation_teacher_id: string | null
          amount: number
          category: string
          created_at: string
          created_by: string | null
          date: string
          id: string
          memo: string | null
          source_key: string | null
          source_kind: string | null
          source_template_id: string | null
          updated_at: string
        }
        Insert: {
          allocation_assistant_id?: string | null
          allocation_class_id?: string | null
          allocation_mode?: string
          allocation_teacher_id?: string | null
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          date?: string
          id?: string
          memo?: string | null
          source_key?: string | null
          source_kind?: string | null
          source_template_id?: string | null
          updated_at?: string
        }
        Update: {
          allocation_assistant_id?: string | null
          allocation_class_id?: string | null
          allocation_mode?: string
          allocation_teacher_id?: string | null
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          date?: string
          id?: string
          memo?: string | null
          source_key?: string | null
          source_kind?: string | null
          source_template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenditures_allocation_assistant_id_fkey"
            columns: ["allocation_assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenditures_allocation_class_id_fkey"
            columns: ["allocation_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenditures_allocation_teacher_id_fkey"
            columns: ["allocation_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenditures_source_template_id_fkey"
            columns: ["source_template_id"]
            isOneToOne: false
            referencedRelation: "recurring_expenditures"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          primary_user_id: string | null
          sibling_percent_override: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          primary_user_id?: string | null
          sibling_percent_override?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          primary_user_id?: string | null
          sibling_percent_override?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "families_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "families_primary_user_id_fkey"
            columns: ["primary_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "families_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_reactions: {
        Row: {
          created_at: string
          id: string
          student_id: string
          submission_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          student_id: string
          submission_id: string
        }
        Update: {
          created_at?: string
          id?: string
          student_id?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_reactions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_reactions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "homework_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      homework_files: {
        Row: {
          created_at: string | null
          file_name: string
          homework_id: string
          id: string
          size_bytes: number
          storage_key: string
        }
        Insert: {
          created_at?: string | null
          file_name: string
          homework_id: string
          id?: string
          size_bytes: number
          storage_key: string
        }
        Update: {
          created_at?: string | null
          file_name?: string
          homework_id?: string
          id?: string
          size_bytes?: number
          storage_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_files_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
        ]
      }
      homework_submissions: {
        Row: {
          assignment_instructions: string | null
          celebration_seen_at: string | null
          created_at: string
          file_name: string | null
          file_size: number | null
          grade: string | null
          graded_at: string | null
          homework_id: string
          id: string
          status: string
          storage_key: string | null
          student_id: string
          submission_text: string | null
          submitted_at: string | null
          teacher_feedback: string | null
          updated_at: string
        }
        Insert: {
          assignment_instructions?: string | null
          celebration_seen_at?: string | null
          created_at?: string
          file_name?: string | null
          file_size?: number | null
          grade?: string | null
          graded_at?: string | null
          homework_id: string
          id?: string
          status?: string
          storage_key?: string | null
          student_id: string
          submission_text?: string | null
          submitted_at?: string | null
          teacher_feedback?: string | null
          updated_at?: string
        }
        Update: {
          assignment_instructions?: string | null
          celebration_seen_at?: string | null
          created_at?: string
          file_name?: string | null
          file_size?: number | null
          grade?: string | null
          graded_at?: string | null
          homework_id?: string
          id?: string
          status?: string
          storage_key?: string | null
          student_id?: string
          submission_text?: string | null
          submitted_at?: string | null
          teacher_feedback?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      homeworks: {
        Row: {
          body: string | null
          class_id: string
          created_at: string | null
          created_by: string | null
          due_date: string | null
          id: string
          submission_type: string
          title: string
          video_max_seconds: number
        }
        Insert: {
          body?: string | null
          class_id: string
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          id?: string
          submission_type?: string
          title: string
          video_max_seconds?: number
        }
        Update: {
          body?: string | null
          class_id?: string
          created_at?: string | null
          created_by?: string | null
          due_date?: string | null
          id?: string
          submission_type?: string
          title?: string
          video_max_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "homeworks_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_restore_2026_07: {
        Row: {
          invoice_id: string
          old_base: number | null
          old_breakdown: Json | null
          old_discount: number | null
          old_frozen: boolean
          old_total: number | null
          restored_at: string
        }
        Insert: {
          invoice_id: string
          old_base?: number | null
          old_breakdown?: Json | null
          old_discount?: number | null
          old_frozen: boolean
          old_total?: number | null
          restored_at?: string
        }
        Update: {
          invoice_id?: string
          old_base?: number | null
          old_breakdown?: Json | null
          old_discount?: number | null
          old_frozen?: boolean
          old_total?: number | null
          restored_at?: string
        }
        Relationships: []
      }
      invoice_sequences: {
        Row: {
          created_at: string
          last_number: number
          year: number
        }
        Insert: {
          created_at?: string
          last_number?: number
          year: number
        }
        Update: {
          created_at?: string
          last_number?: number
          year?: number
        }
        Relationships: []
      }
      invoices: {
        Row: {
          base_amount: number
          carry_in_credit: number | null
          carry_in_debt: number | null
          carry_out_credit: number | null
          carry_out_debt: number | null
          class_breakdown: Json | null
          confirmation_notes: string | null
          confirmation_status: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          discount_amount: number
          frozen_reason: string | null
          id: string
          month: string
          number: string | null
          paid_amount: number
          pdf_storage_key: string | null
          recorded_payment: number | null
          review_flags: Json | null
          status: Database["public"]["Enums"]["invoice_status"]
          student_id: string
          total_amount: number
          tuition_frozen: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          base_amount?: number
          carry_in_credit?: number | null
          carry_in_debt?: number | null
          carry_out_credit?: number | null
          carry_out_debt?: number | null
          class_breakdown?: Json | null
          confirmation_notes?: string | null
          confirmation_status?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          frozen_reason?: string | null
          id?: string
          month: string
          number?: string | null
          paid_amount?: number
          pdf_storage_key?: string | null
          recorded_payment?: number | null
          review_flags?: Json | null
          status?: Database["public"]["Enums"]["invoice_status"]
          student_id: string
          total_amount?: number
          tuition_frozen?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          base_amount?: number
          carry_in_credit?: number | null
          carry_in_debt?: number | null
          carry_out_credit?: number | null
          carry_out_debt?: number | null
          class_breakdown?: Json | null
          confirmation_notes?: string | null
          confirmation_status?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          frozen_reason?: string | null
          id?: string
          month?: string
          number?: string | null
          paid_amount?: number
          pdf_storage_key?: string | null
          recorded_payment?: number | null
          review_flags?: Json | null
          status?: Database["public"]["Enums"]["invoice_status"]
          student_id?: string
          total_amount?: number
          tuition_frozen?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      job_lock: {
        Row: {
          finished_at: string | null
          job: string
          month: string
          started_at: string
        }
        Insert: {
          finished_at?: string | null
          job: string
          month: string
          started_at?: string
        }
        Update: {
          finished_at?: string | null
          job?: string
          month?: string
          started_at?: string
        }
        Relationships: []
      }
      journal_audit: {
        Row: {
          action: Database["public"]["Enums"]["journal_action"]
          actor_user_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          journal_id: string
        }
        Insert: {
          action: Database["public"]["Enums"]["journal_action"]
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          journal_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["journal_action"]
          actor_user_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          journal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_audit_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          class_id: string | null
          content: string
          created_at: string
          created_by: string | null
          id: string
          is_private: boolean
          student_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          class_id?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_private?: boolean
          student_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          class_id?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_private?: boolean
          student_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_members: {
        Row: {
          accepted_at: string | null
          id: string
          invited_at: string
          journal_id: string
          role: Database["public"]["Enums"]["journal_member_role"]
          status: Database["public"]["Enums"]["journal_member_status"]
          user_id: string
        }
        Insert: {
          accepted_at?: string | null
          id?: string
          invited_at?: string
          journal_id: string
          role?: Database["public"]["Enums"]["journal_member_role"]
          status?: Database["public"]["Enums"]["journal_member_status"]
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          id?: string
          invited_at?: string
          journal_id?: string
          role?: Database["public"]["Enums"]["journal_member_role"]
          status?: Database["public"]["Enums"]["journal_member_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_members_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      journals: {
        Row: {
          class_id: string | null
          content_rich: string | null
          created_at: string
          id: string
          is_deleted: boolean
          owner_user_id: string
          student_id: string | null
          title: string
          type: Database["public"]["Enums"]["journal_type"]
          updated_at: string
        }
        Insert: {
          class_id?: string | null
          content_rich?: string | null
          created_at?: string
          id?: string
          is_deleted?: boolean
          owner_user_id: string
          student_id?: string | null
          title: string
          type: Database["public"]["Enums"]["journal_type"]
          updated_at?: string
        }
        Update: {
          class_id?: string | null
          content_rich?: string | null
          created_at?: string
          id?: string
          is_deleted?: boolean
          owner_user_id?: string
          student_id?: string | null
          title?: string
          type?: Database["public"]["Enums"]["journal_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "journals_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journals_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      language_support_overrides: {
        Row: {
          concept: string
          owner_user_id: string
          pictogram: number
          updated_at: string
        }
        Insert: {
          concept: string
          owner_user_id: string
          pictogram: number
          updated_at?: string
        }
        Update: {
          concept?: string
          owner_user_id?: string
          pictogram?: number
          updated_at?: string
        }
        Relationships: []
      }
      language_support_set_classes: {
        Row: {
          active: boolean
          class_id: string
          created_at: string
          created_by: string | null
          set_id: string
        }
        Insert: {
          active?: boolean
          class_id: string
          created_at?: string
          created_by?: string | null
          set_id: string
        }
        Update: {
          active?: boolean
          class_id?: string
          created_at?: string
          created_by?: string | null
          set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "language_support_set_classes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "language_support_set_classes_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "language_support_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      language_support_sets: {
        Row: {
          created_at: string
          description: string | null
          id: string
          owner_user_id: string
          sentences: Json
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          owner_user_id: string
          sentences?: Json
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          owner_user_id?: string
          sentences?: Json
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ledger_accounts: {
        Row: {
          code: Database["public"]["Enums"]["account_code"]
          created_at: string
          id: string
          student_id: string
          updated_at: string
        }
        Insert: {
          code: Database["public"]["Enums"]["account_code"]
          created_at?: string
          id?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          code?: Database["public"]["Enums"]["account_code"]
          created_at?: string
          id?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          credit: number
          debit: number
          id: string
          memo: string | null
          month: string
          occurred_at: string
          tx_id: string
          tx_key: string | null
          updated_at: string
        }
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          credit?: number
          debit?: number
          id?: string
          memo?: string | null
          month: string
          occurred_at?: string
          tx_id: string
          tx_key?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          credit?: number
          debit?: number
          id?: string
          memo?: string | null
          month?: string
          occurred_at?: string
          tx_id?: string
          tx_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_child_taps: {
        Row: {
          chip: string
          position: number
          session_id: string
          student_id: string
          tapped_at: string
          tapped_by: string | null
          target: string
        }
        Insert: {
          chip: string
          position: number
          session_id: string
          student_id: string
          tapped_at?: string
          tapped_by?: string | null
          target?: string
        }
        Update: {
          chip?: string
          position?: number
          session_id?: string
          student_id?: string
          tapped_at?: string
          tapped_by?: string | null
          target?: string
        }
        Relationships: []
      }
      lesson_highlight_cards: {
        Row: {
          class_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          quote_en: string
          quote_vi: string | null
          session_id: string
          show_until: string | null
          source: string
          status: string
          student_id: string
          t_end_ms: number | null
          t_start_ms: number | null
          tag: string
          tag_word: string | null
          why: Json
        }
        Insert: {
          class_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          quote_en: string
          quote_vi?: string | null
          session_id: string
          show_until?: string | null
          source: string
          status?: string
          student_id: string
          t_end_ms?: number | null
          t_start_ms?: number | null
          tag: string
          tag_word?: string | null
          why?: Json
        }
        Update: {
          class_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          quote_en?: string
          quote_vi?: string | null
          session_id?: string
          show_until?: string | null
          source?: string
          status?: string
          student_id?: string
          t_end_ms?: number | null
          t_start_ms?: number | null
          tag?: string
          tag_word?: string | null
          why?: Json
        }
        Relationships: [
          {
            foreignKeyName: "lesson_highlight_cards_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_cards_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_cards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_highlight_marks: {
        Row: {
          at: string
          class_id: string
          client_at: string | null
          created_at: string
          id: string
          made_by: string
          offset_ms: number | null
          recording_id: string | null
          session_id: string
          student_ids: string[]
        }
        Insert: {
          at?: string
          class_id?: string
          client_at?: string | null
          created_at?: string
          id?: string
          made_by?: string
          offset_ms?: number | null
          recording_id?: string | null
          session_id: string
          student_ids?: string[]
        }
        Update: {
          at?: string
          class_id?: string
          client_at?: string | null
          created_at?: string
          id?: string
          made_by?: string
          offset_ms?: number | null
          recording_id?: string | null
          session_id?: string
          student_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "lesson_highlight_marks_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_marks_recording_id_fkey"
            columns: ["recording_id"]
            isOneToOne: false
            referencedRelation: "class_recordings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_marks_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_highlight_runs: {
        Row: {
          class_id: string
          created_at: string
          id: string
          judged_at: string | null
          model: string | null
          moments: number
          reason: string | null
          recording_id: string | null
          session_id: string
          started_at: string
          stats: Json
          status: string
          updated_at: string
          usage: Json | null
        }
        Insert: {
          class_id?: string
          created_at?: string
          id?: string
          judged_at?: string | null
          model?: string | null
          moments?: number
          reason?: string | null
          recording_id?: string | null
          session_id: string
          started_at?: string
          stats?: Json
          status?: string
          updated_at?: string
          usage?: Json | null
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          judged_at?: string | null
          model?: string | null
          moments?: number
          reason?: string | null
          recording_id?: string | null
          session_id?: string
          started_at?: string
          stats?: Json
          status?: string
          updated_at?: string
          usage?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_highlight_runs_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_runs_recording_id_fkey"
            columns: ["recording_id"]
            isOneToOne: false
            referencedRelation: "class_recordings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_highlight_runs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_overviews: {
        Row: {
          class_id: string
          created_at: string
          edited_by_teacher: boolean
          homework: string | null
          id: string
          lesson_date: string
          materials: Json
          summary: string | null
          title: string | null
          transcript_id: string | null
          updated_at: string
        }
        Insert: {
          class_id: string
          created_at?: string
          edited_by_teacher?: boolean
          homework?: string | null
          id?: string
          lesson_date: string
          materials?: Json
          summary?: string | null
          title?: string | null
          transcript_id?: string | null
          updated_at?: string
        }
        Update: {
          class_id?: string
          created_at?: string
          edited_by_teacher?: boolean
          homework?: string | null
          id?: string
          lesson_date?: string
          materials?: Json
          summary?: string | null
          title?: string | null
          transcript_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_overviews_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_overviews_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: true
            referencedRelation: "class_transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_resources: {
        Row: {
          caption: string | null
          class_id: string
          created_at: string
          id: string
          storage_path: string
          transcript_id: string
          uploaded_by: string
        }
        Insert: {
          caption?: string | null
          class_id: string
          created_at?: string
          id?: string
          storage_path: string
          transcript_id: string
          uploaded_by: string
        }
        Update: {
          caption?: string | null
          class_id?: string
          created_at?: string
          id?: string
          storage_path?: string
          transcript_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_resources_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_resources_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "class_transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_finance_snapshots: {
        Row: {
          base_amount: number
          carry_in_credit: number
          carry_in_debt: number
          carry_out_credit: number
          carry_out_debt: number
          close_reason: string | null
          closed_at: string
          closed_by: string | null
          final_payable: number
          id: string
          month: string
          recorded_payment: number
          session_count: number
          source_payload: Json
          student_id: string
          supersede_reason: string | null
          superseded_at: string | null
          superseded_by: string | null
          total_amount: number
          total_discount: number
          version: number
        }
        Insert: {
          base_amount?: number
          carry_in_credit?: number
          carry_in_debt?: number
          carry_out_credit?: number
          carry_out_debt?: number
          close_reason?: string | null
          closed_at?: string
          closed_by?: string | null
          final_payable: number
          id?: string
          month: string
          recorded_payment?: number
          session_count?: number
          source_payload: Json
          student_id: string
          supersede_reason?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          total_amount?: number
          total_discount?: number
          version?: number
        }
        Update: {
          base_amount?: number
          carry_in_credit?: number
          carry_in_debt?: number
          carry_out_credit?: number
          carry_out_debt?: number
          close_reason?: string | null
          closed_at?: string
          closed_by?: string | null
          final_payable?: number
          id?: string
          month?: string
          recorded_payment?: number
          session_count?: number
          source_payload?: Json
          student_id?: string
          supersede_reason?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          total_amount?: number
          total_discount?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_finance_snapshots_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_leaders: {
        Row: {
          class_id: string
          created_at: string
          id: string
          month: string
          student_id: string
          total_points: number
        }
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          month: string
          student_id: string
          total_points: number
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          month?: string
          student_id?: string
          total_points?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_leaders_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_leaders_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          journal_id: string | null
          message: string | null
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          journal_id?: string | null
          message?: string | null
          metadata?: Json | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          journal_id?: string | null
          message?: string | null
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      pause_windows: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          from_date: string
          id: string
          memo: string | null
          student_id: string
          to_date: string
        }
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          from_date: string
          id?: string
          memo?: string | null
          student_id: string
          to_date: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          from_date?: string
          id?: string
          memo?: string | null
          student_id?: string
          to_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "pause_windows_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pause_windows_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_allocations: {
        Row: {
          allocated_amount: number
          allocation_order: number
          created_at: string
          created_by: string | null
          id: string
          parent_payment_id: string
          student_id: string
        }
        Insert: {
          allocated_amount: number
          allocation_order: number
          created_at?: string
          created_by?: string | null
          id?: string
          parent_payment_id: string
          student_id: string
        }
        Update: {
          allocated_amount?: number
          allocation_order?: number
          created_at?: string
          created_by?: string | null
          id?: string
          parent_payment_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_allocations_parent_payment_id_fkey"
            columns: ["parent_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_deletions: {
        Row: {
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string
          id: string
          payment_id: string
          snapshot: Json
        }
        Insert: {
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason: string
          id?: string
          payment_id: string
          snapshot: Json
        }
        Update: {
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string
          id?: string
          payment_id?: string
          snapshot?: Json
        }
        Relationships: []
      }
      payment_modifications: {
        Row: {
          after_data: Json
          before_data: Json
          created_at: string
          created_by: string | null
          id: string
          modification_reason: string | null
          new_payment_id: string | null
          original_payment_id: string
          reversal_payment_id: string | null
        }
        Insert: {
          after_data: Json
          before_data: Json
          created_at?: string
          created_by?: string | null
          id?: string
          modification_reason?: string | null
          new_payment_id?: string | null
          original_payment_id: string
          reversal_payment_id?: string | null
        }
        Update: {
          after_data?: Json
          before_data?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          modification_reason?: string | null
          new_payment_id?: string | null
          original_payment_id?: string
          reversal_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_modifications_new_payment_id_fkey"
            columns: ["new_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_modifications_original_payment_id_fkey"
            columns: ["original_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_modifications_reversal_payment_id_fkey"
            columns: ["reversal_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          family_id: string | null
          id: string
          memo: string | null
          method: string
          month: string | null
          occurred_at: string
          parent_payment_id: string | null
          source: string
          student_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          memo?: string | null
          method: string
          month?: string | null
          occurred_at?: string
          parent_payment_id?: string | null
          source?: string
          student_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          family_id?: string | null
          id?: string
          memo?: string | null
          method?: string
          month?: string | null
          occurred_at?: string
          parent_payment_id?: string | null
          source?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_parent_payment_id_fkey"
            columns: ["parent_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_adjustments: {
        Row: {
          amount_vnd: number
          assistant_id: string | null
          created_at: string
          created_by: string | null
          id: string
          month: string
          origin_month: string
          reason: string
          teacher_id: string | null
        }
        Insert: {
          amount_vnd: number
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          month: string
          origin_month: string
          reason: string
          teacher_id?: string | null
        }
        Update: {
          amount_vnd?: number
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          month?: string
          origin_month?: string
          reason?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_adjustments_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_adjustments_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_lines: {
        Row: {
          assistant_id: string | null
          created_at: string
          created_by: string | null
          hourly_rate_vnd: number
          id: string
          month: string
          pay_rate_type: string
          per_session_rate_vnd: number
          sessions_count: number
          staff_name: string
          teacher_id: string | null
          total_amount_vnd: number
          total_minutes: number
        }
        Insert: {
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          hourly_rate_vnd?: number
          id?: string
          month: string
          pay_rate_type: string
          per_session_rate_vnd?: number
          sessions_count?: number
          staff_name: string
          teacher_id?: string | null
          total_amount_vnd?: number
          total_minutes?: number
        }
        Update: {
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          hourly_rate_vnd?: number
          id?: string
          month?: string
          pay_rate_type?: string
          per_session_rate_vnd?: number
          sessions_count?: number
          staff_name?: string
          teacher_id?: string | null
          total_amount_vnd?: number
          total_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_lines_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_lines_month_fkey"
            columns: ["month"]
            isOneToOne: false
            referencedRelation: "payroll_periods"
            referencedColumns: ["month"]
          },
          {
            foreignKeyName: "payroll_lines_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_periods: {
        Row: {
          created_at: string
          locked_at: string | null
          locked_by: string | null
          month: string
          note: string | null
          reopen_reason: string | null
          reopened_at: string | null
          reopened_by: string | null
          status: string
        }
        Insert: {
          created_at?: string
          locked_at?: string | null
          locked_by?: string | null
          month: string
          note?: string | null
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          locked_at?: string | null
          locked_by?: string | null
          month?: string
          note?: string | null
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          status?: string
        }
        Relationships: []
      }
      payroll_summaries: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          month: string
          sessions_count: number
          teacher_id: string
          total_amount: number
          total_hours: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          month: string
          sessions_count?: number
          teacher_id: string
          total_amount?: number
          total_hours?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          month?: string
          sessions_count?: number
          teacher_id?: string
          total_amount?: number
          total_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_summaries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      point_transactions: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          date: string
          homework_id: string | null
          homework_title: string | null
          id: string
          month: string
          notes: string | null
          points: number
          session_id: string | null
          student_id: string
          type: string
        }
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          date: string
          homework_id?: string | null
          homework_title?: string | null
          id?: string
          month?: string
          notes?: string | null
          points: number
          session_id?: string | null
          student_id: string
          type: string
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          date?: string
          homework_id?: string | null
          homework_title?: string | null
          id?: string
          month?: string
          notes?: string | null
          points?: number
          session_id?: string | null
          student_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_transactions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          cefr_level: string | null
          created_at: string | null
          display_name: string | null
          id: string
          school_class: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          cefr_level?: string | null
          created_at?: string | null
          display_name?: string | null
          id: string
          school_class?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          cefr_level?: string | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          school_class?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      recurring_applications: {
        Row: {
          applied_at: string
          applied_by: string | null
          automatic: boolean
          month: string
          template_id: string
        }
        Insert: {
          applied_at?: string
          applied_by?: string | null
          automatic?: boolean
          month: string
          template_id: string
        }
        Update: {
          applied_at?: string
          applied_by?: string | null
          automatic?: boolean
          month?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_applications_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "recurring_expenditures"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expenditures: {
        Row: {
          allocation_assistant_id: string | null
          allocation_class_id: string | null
          allocation_mode: string
          allocation_teacher_id: string | null
          amount: number
          category: string
          created_at: string
          created_by: string | null
          day_of_month: number
          end_month: string | null
          id: string
          is_active: boolean
          memo: string | null
          start_month: string
          updated_at: string
        }
        Insert: {
          allocation_assistant_id?: string | null
          allocation_class_id?: string | null
          allocation_mode?: string
          allocation_teacher_id?: string | null
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          end_month?: string | null
          id?: string
          is_active?: boolean
          memo?: string | null
          start_month?: string
          updated_at?: string
        }
        Update: {
          allocation_assistant_id?: string | null
          allocation_class_id?: string | null
          allocation_mode?: string
          allocation_teacher_id?: string | null
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          end_month?: string | null
          id?: string
          is_active?: boolean
          memo?: string | null
          start_month?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expenditures_allocation_assistant_id_fkey"
            columns: ["allocation_assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_expenditures_allocation_class_id_fkey"
            columns: ["allocation_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_expenditures_allocation_teacher_id_fkey"
            columns: ["allocation_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_bonuses: {
        Row: {
          cadence: Database["public"]["Enums"]["discount_cadence"]
          created_at: string
          created_by: string | null
          effective_from: string
          effective_to: string | null
          id: string
          note: string | null
          student_id: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at: string
          updated_by: string | null
          value: number
        }
        Insert: {
          cadence: Database["public"]["Enums"]["discount_cadence"]
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          student_id: string
          type: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          cadence?: Database["public"]["Enums"]["discount_cadence"]
          created_at?: string
          created_by?: string | null
          effective_from?: string
          effective_to?: string | null
          id?: string
          note?: string | null
          student_id?: string
          type?: Database["public"]["Enums"]["discount_type"]
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "referral_bonuses_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      resource_class_access: {
        Row: {
          class_id: string
          id: string
          resource_id: string
        }
        Insert: {
          class_id: string
          id?: string
          resource_id: string
        }
        Update: {
          class_id?: string
          id?: string
          resource_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resource_class_access_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resource_class_access_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "resources"
            referencedColumns: ["id"]
          },
        ]
      }
      resources: {
        Row: {
          blooms_levels: string[] | null
          created_at: string
          description: string | null
          external_url: string | null
          file_name: string | null
          file_size: number | null
          file_type: string | null
          id: string
          pyp_themes: string[] | null
          storage_key: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string
          uploaded_by: string
          visibility: string
          vocab_tags: string[] | null
        }
        Insert: {
          blooms_levels?: string[] | null
          created_at?: string
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          pyp_themes?: string[] | null
          storage_key?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          uploaded_by: string
          visibility?: string
          vocab_tags?: string[] | null
        }
        Update: {
          blooms_levels?: string[] | null
          created_at?: string
          description?: string | null
          external_url?: string | null
          file_name?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          pyp_themes?: string[] | null
          storage_key?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string
          visibility?: string
          vocab_tags?: string[] | null
        }
        Relationships: []
      }
      schedule_runner: {
        Row: {
          id: number
          token: string
          updated_at: string
        }
        Insert: {
          id?: number
          token: string
          updated_at?: string
        }
        Update: {
          id?: number
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      session_participants: {
        Row: {
          absence_note: string | null
          attended: boolean
          created_at: string
          created_by: string | null
          id: string
          participant_type: string
          session_id: string
          teacher_id: string | null
          teaching_assistant_id: string | null
        }
        Insert: {
          absence_note?: string | null
          attended?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          participant_type?: string
          session_id: string
          teacher_id?: string | null
          teaching_assistant_id?: string | null
        }
        Update: {
          absence_note?: string | null
          attended?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          participant_type?: string
          session_id?: string
          teacher_id?: string | null
          teaching_assistant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "session_participants_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_participants_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_participants_teaching_assistant_id_fkey"
            columns: ["teaching_assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          canceled_at: string | null
          canceled_by: string | null
          canceled_reason: string | null
          class_id: string
          created_at: string
          created_by: string | null
          date: string
          end_time: string
          id: string
          is_manual: boolean
          manual_reason: string | null
          notes: string | null
          rate_override_vnd: number | null
          start_time: string
          status: Database["public"]["Enums"]["session_status"]
          teacher_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          canceled_at?: string | null
          canceled_by?: string | null
          canceled_reason?: string | null
          class_id: string
          created_at?: string
          created_by?: string | null
          date: string
          end_time: string
          id?: string
          is_manual?: boolean
          manual_reason?: string | null
          notes?: string | null
          rate_override_vnd?: number | null
          start_time: string
          status?: Database["public"]["Enums"]["session_status"]
          teacher_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          canceled_at?: string | null
          canceled_by?: string | null
          canceled_reason?: string | null
          class_id?: string
          created_at?: string
          created_by?: string | null
          date?: string
          end_time?: string
          id?: string
          is_manual?: boolean
          manual_reason?: string | null
          notes?: string | null
          rate_override_vnd?: number | null
          start_time?: string
          status?: Database["public"]["Enums"]["session_status"]
          teacher_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      settlements: {
        Row: {
          after_balance: number
          amount: number
          approver_id: string | null
          before_balance: number
          consent_given: boolean | null
          created_at: string
          created_by: string | null
          id: string
          month: string
          reason: string | null
          settlement_type: string
          student_id: string
          tx_id: string
        }
        Insert: {
          after_balance: number
          amount: number
          approver_id?: string | null
          before_balance: number
          consent_given?: boolean | null
          created_at?: string
          created_by?: string | null
          id?: string
          month: string
          reason?: string | null
          settlement_type: string
          student_id: string
          tx_id: string
        }
        Update: {
          after_balance?: number
          amount?: number
          approver_id?: string | null
          before_balance?: number
          consent_given?: boolean | null
          created_at?: string
          created_by?: string | null
          id?: string
          month?: string
          reason?: string | null
          settlement_type?: string
          student_id?: string
          tx_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "settlements_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      sibling_discount_state: {
        Row: {
          computed_at: string
          family_id: string
          month: string
          projected_base_snapshot: number | null
          reason: string | null
          sibling_percent: number
          status: string
          winner_class_id: string | null
          winner_student_id: string | null
        }
        Insert: {
          computed_at?: string
          family_id: string
          month: string
          projected_base_snapshot?: number | null
          reason?: string | null
          sibling_percent: number
          status: string
          winner_class_id?: string | null
          winner_student_id?: string | null
        }
        Update: {
          computed_at?: string
          family_id?: string
          month?: string
          projected_base_snapshot?: number | null
          reason?: string | null
          sibling_percent?: number
          status?: string
          winner_class_id?: string | null
          winner_student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sibling_discount_state_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sibling_discount_state_winner_class_id_fkey"
            columns: ["winner_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sibling_discount_state_winner_student_id_fkey"
            columns: ["winner_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      site_announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string
          display_type: string
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_dismissible: boolean
          placement: string
          priority: number
          starts_at: string | null
          style_config: Json
          target_audience: string
          target_class_ids: string[] | null
          target_student_ids: string[] | null
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by: string
          display_type?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_dismissible?: boolean
          placement?: string
          priority?: number
          starts_at?: string | null
          style_config?: Json
          target_audience?: string
          target_class_ids?: string[] | null
          target_student_ids?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          display_type?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_dismissible?: boolean
          placement?: string
          priority?: number
          starts_at?: string | null
          style_config?: Json
          target_audience?: string
          target_class_ids?: string[] | null
          target_student_ids?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      skill_assessments: {
        Row: {
          class_id: string
          created_at: string | null
          created_by: string | null
          date: string
          id: string
          score: number
          session_id: string | null
          skill: string
          student_id: string
          teacher_comment: string | null
        }
        Insert: {
          class_id: string
          created_at?: string | null
          created_by?: string | null
          date?: string
          id?: string
          score: number
          session_id?: string | null
          skill: string
          student_id: string
          teacher_comment?: string | null
        }
        Update: {
          class_id?: string
          created_at?: string | null
          created_by?: string | null
          date?: string
          id?: string
          score?: number
          session_id?: string | null
          skill?: string
          student_id?: string
          teacher_comment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "skill_assessments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_assessments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_assessments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      srs_cards: {
        Row: {
          back: string
          created_at: string
          due_date: string
          ease_factor: number
          error_log_id: string | null
          front: string
          hint: string | null
          id: string
          interval_days: number
          lapses: number
          last_reviewed_at: string | null
          repetitions: number
          source: string
          student_id: string
          suspended: boolean
          vocab_entry_id: string | null
        }
        Insert: {
          back: string
          created_at?: string
          due_date?: string
          ease_factor?: number
          error_log_id?: string | null
          front: string
          hint?: string | null
          id?: string
          interval_days?: number
          lapses?: number
          last_reviewed_at?: string | null
          repetitions?: number
          source?: string
          student_id: string
          suspended?: boolean
          vocab_entry_id?: string | null
        }
        Update: {
          back?: string
          created_at?: string
          due_date?: string
          ease_factor?: number
          error_log_id?: string | null
          front?: string
          hint?: string | null
          id?: string
          interval_days?: number
          lapses?: number
          last_reviewed_at?: string | null
          repetitions?: number
          source?: string
          student_id?: string
          suspended?: boolean
          vocab_entry_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "srs_cards_error_log_id_fkey"
            columns: ["error_log_id"]
            isOneToOne: false
            referencedRelation: "student_error_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "srs_cards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "srs_cards_vocab_entry_id_fkey"
            columns: ["vocab_entry_id"]
            isOneToOne: false
            referencedRelation: "student_vocabulary_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      srs_reviews: {
        Row: {
          card_id: string
          id: string
          interval_after: number | null
          interval_before: number | null
          rating: number
          reviewed_at: string
          student_id: string
        }
        Insert: {
          card_id: string
          id?: string
          interval_after?: number | null
          interval_before?: number | null
          rating: number
          reviewed_at?: string
          student_id: string
        }
        Update: {
          card_id?: string
          id?: string
          interval_after?: number | null
          interval_before?: number | null
          rating?: number
          reviewed_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "srs_reviews_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "srs_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "srs_reviews_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_pay_rates: {
        Row: {
          assistant_id: string | null
          created_at: string
          created_by: string | null
          effective_from: string
          hourly_rate_vnd: number
          id: string
          note: string | null
          pay_rate_type: string
          per_session_rate_vnd: number
          teacher_id: string | null
        }
        Insert: {
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          effective_from: string
          hourly_rate_vnd?: number
          id?: string
          note?: string | null
          pay_rate_type?: string
          per_session_rate_vnd?: number
          teacher_id?: string | null
        }
        Update: {
          assistant_id?: string | null
          created_at?: string
          created_by?: string | null
          effective_from?: string
          hourly_rate_vnd?: number
          id?: string
          note?: string | null
          pay_rate_type?: string
          per_session_rate_vnd?: number
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_pay_rates_assistant_id_fkey"
            columns: ["assistant_id"]
            isOneToOne: false
            referencedRelation: "teaching_assistants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_pay_rates_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_class_map: {
        Row: {
          class_id: string
          created_at: string
          created_by: string | null
          enabled: boolean
          stars_class_id: string
          teacher_id: string | null
        }
        Insert: {
          class_id: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          stars_class_id: string
          teacher_id?: string | null
        }
        Update: {
          class_id?: string
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          stars_class_id?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stars_class_map_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_class_map_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_homework_map: {
        Row: {
          created_at: string
          homework_id: string
          seq: number
          stars_homework_ref: string
          wrote: Json | null
        }
        Insert: {
          created_at?: string
          homework_id: string
          seq?: number
          stars_homework_ref: string
          wrote?: Json | null
        }
        Update: {
          created_at?: string
          homework_id?: string
          seq?: number
          stars_homework_ref?: string
          wrote?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "stars_homework_map_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: true
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_student_map: {
        Row: {
          created_at: string
          created_by: string | null
          stars_student_id: string
          student_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          stars_student_id: string
          student_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          stars_student_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stars_student_map_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_attendance_state: {
        Row: {
          event_id: string
          session_id: string
          status: string
          student_id: string
          updated_at: string
        }
        Insert: {
          event_id: string
          session_id: string
          status: string
          student_id: string
          updated_at?: string
        }
        Update: {
          event_id?: string
          session_id?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_attendance_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_sync_attendance_state_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_conflicts: {
        Row: {
          detected_at: string
          event_id: string
          id: string
          ours: Json
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          session_id: string | null
          student_id: string | null
          theirs: Json
        }
        Insert: {
          detected_at?: string
          event_id: string
          id?: string
          ours: Json
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          session_id?: string | null
          student_id?: string | null
          theirs: Json
        }
        Update: {
          detected_at?: string
          event_id?: string
          id?: string
          ours?: Json
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          session_id?: string | null
          student_id?: string | null
          theirs?: Json
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_conflicts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "stars_sync_events"
            referencedColumns: ["event_id"]
          },
          {
            foreignKeyName: "stars_sync_conflicts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_sync_conflicts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_connection: {
        Row: {
          default_teacher_id: string | null
          enabled: boolean
          endpoint_label: string | null
          id: boolean
          max_points_per_day: number
          max_points_per_event: number
          sync_from: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          default_teacher_id?: string | null
          enabled?: boolean
          endpoint_label?: string | null
          id?: boolean
          max_points_per_day?: number
          max_points_per_event?: number
          sync_from?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          default_teacher_id?: string | null
          enabled?: boolean
          endpoint_label?: string | null
          id?: boolean
          max_points_per_day?: number
          max_points_per_event?: number
          sync_from?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_connection_default_teacher_id_fkey"
            columns: ["default_teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_cursor: {
        Row: {
          id: boolean
          last_error: string | null
          last_run_at: string | null
          last_run_by: string | null
          last_seq: number
          last_summary: Json | null
          locked_until: string | null
        }
        Insert: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_run_by?: string | null
          last_seq?: number
          last_summary?: Json | null
          locked_until?: string | null
        }
        Update: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_run_by?: string | null
          last_seq?: number
          last_summary?: Json | null
          locked_until?: string | null
        }
        Relationships: []
      }
      stars_sync_effects: {
        Row: {
          attempts: number
          class_id: string | null
          dedupe_key: string
          generation: number
          id: number
          kind: string
          last_error: string | null
          lesson_date: string | null
          month: string | null
          queued_at: string
          session_id: string | null
          student_id: string
        }
        Insert: {
          attempts?: number
          class_id?: string | null
          dedupe_key: string
          generation?: number
          id?: number
          kind: string
          last_error?: string | null
          lesson_date?: string | null
          month?: string | null
          queued_at?: string
          session_id?: string | null
          student_id: string
        }
        Update: {
          attempts?: number
          class_id?: string | null
          dedupe_key?: string
          generation?: number
          id?: number
          kind?: string
          last_error?: string | null
          lesson_date?: string | null
          month?: string | null
          queued_at?: string
          session_id?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_effects_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_sync_effects_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_sync_effects_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_events: {
        Row: {
          applied_ref: Json | null
          attempts: number
          event_id: string
          kind: string
          lesson_date: string | null
          outcome: string
          outcome_note: string | null
          processed_at: string
          raw: Json
          received_at: string
          seq: number
          stars_class_id: string | null
          stars_student_id: string | null
        }
        Insert: {
          applied_ref?: Json | null
          attempts?: number
          event_id: string
          kind: string
          lesson_date?: string | null
          outcome: string
          outcome_note?: string | null
          processed_at?: string
          raw: Json
          received_at?: string
          seq: number
          stars_class_id?: string | null
          stars_student_id?: string | null
        }
        Update: {
          applied_ref?: Json | null
          attempts?: number
          event_id?: string
          kind?: string
          lesson_date?: string | null
          outcome?: string
          outcome_note?: string | null
          processed_at?: string
          raw?: Json
          received_at?: string
          seq?: number
          stars_class_id?: string | null
          stars_student_id?: string | null
        }
        Relationships: []
      }
      stars_sync_grade_state: {
        Row: {
          event_id: string
          grade: string
          homework_id: string
          points: number | null
          prev: Json
          seq: number
          student_id: string
          updated_at: string
        }
        Insert: {
          event_id: string
          grade: string
          homework_id: string
          points?: number | null
          prev: Json
          seq: number
          student_id: string
          updated_at?: string
        }
        Update: {
          event_id?: string
          grade?: string
          homework_id?: string
          points?: number | null
          prev?: Json
          seq?: number
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_grade_state_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stars_sync_grade_state_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_held_flips: {
        Row: {
          event_id: string
          flipped_at: string
          session_id: string
        }
        Insert: {
          event_id: string
          flipped_at?: string
          session_id: string
        }
        Update: {
          event_id?: string
          flipped_at?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stars_sync_held_flips_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      stars_sync_secrets: {
        Row: {
          cron_token: string
          function_key: string | null
          function_url: string | null
          id: boolean
          updated_at: string
        }
        Insert: {
          cron_token?: string
          function_key?: string | null
          function_url?: string | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          cron_token?: string
          function_key?: string | null
          function_url?: string | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      student_access_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          login_email: string
          revoked_at: string | null
          student_id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          login_email: string
          revoked_at?: string | null
          student_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          login_email?: string
          revoked_at?: string | null
          student_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_access_codes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_attendance_streaks: {
        Row: {
          bonuses_awarded: number | null
          class_id: string
          consecutive_days: number | null
          created_at: string | null
          id: string
          last_attendance_date: string | null
          student_id: string
          updated_at: string | null
        }
        Insert: {
          bonuses_awarded?: number | null
          class_id: string
          consecutive_days?: number | null
          created_at?: string | null
          id?: string
          last_attendance_date?: string | null
          student_id: string
          updated_at?: string | null
        }
        Update: {
          bonuses_awarded?: number | null
          class_id?: string
          consecutive_days?: number | null
          created_at?: string | null
          id?: string
          last_attendance_date?: string | null
          student_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_attendance_streaks_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_attendance_streaks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_error_log: {
        Row: {
          cefr_topic: string | null
          class_id: string | null
          corrected_text: string | null
          created_at: string
          created_by: string | null
          error_text: string
          error_type: string
          id: string
          notes: string | null
          resolved: boolean
          severity: number
          source: string
          source_id: string | null
          student_id: string
        }
        Insert: {
          cefr_topic?: string | null
          class_id?: string | null
          corrected_text?: string | null
          created_at?: string
          created_by?: string | null
          error_text: string
          error_type?: string
          id?: string
          notes?: string | null
          resolved?: boolean
          severity?: number
          source?: string
          source_id?: string | null
          student_id: string
        }
        Update: {
          cefr_topic?: string | null
          class_id?: string | null
          corrected_text?: string | null
          created_at?: string
          created_by?: string | null
          error_text?: string
          error_type?: string
          id?: string
          notes?: string | null
          resolved?: boolean
          severity?: number
          source?: string
          source_id?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_error_log_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_error_log_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_learning_profiles: {
        Row: {
          cefr_estimate: string | null
          last_event_at: string | null
          strengths: Json
          struggles: Json
          student_id: string
          summary: string | null
          transcripts_analyzed: number
          updated_at: string
          version: number
          vocab_words: number
          works_analyzed: number
        }
        Insert: {
          cefr_estimate?: string | null
          last_event_at?: string | null
          strengths?: Json
          struggles?: Json
          student_id: string
          summary?: string | null
          transcripts_analyzed?: number
          updated_at?: string
          version?: number
          vocab_words?: number
          works_analyzed?: number
        }
        Update: {
          cefr_estimate?: string | null
          last_event_at?: string | null
          strengths?: Json
          struggles?: Json
          student_id?: string
          summary?: string | null
          transcripts_analyzed?: number
          updated_at?: string
          version?: number
          vocab_words?: number
          works_analyzed?: number
        }
        Relationships: [
          {
            foreignKeyName: "student_learning_profiles_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_login_streaks: {
        Row: {
          created_at: string | null
          current_streak: number | null
          id: string
          last_homework_check: string | null
          last_login_date: string | null
          longest_streak: number | null
          streak_freeze_count: number | null
          student_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          current_streak?: number | null
          id?: string
          last_homework_check?: string | null
          last_login_date?: string | null
          longest_streak?: number | null
          streak_freeze_count?: number | null
          student_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          current_streak?: number | null
          id?: string
          last_homework_check?: string | null
          last_login_date?: string | null
          longest_streak?: number | null
          streak_freeze_count?: number | null
          student_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_login_streaks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_nicknames: {
        Row: {
          added_by: string | null
          class_id: string | null
          created_at: string
          id: string
          nickname: string
          student_id: string
        }
        Insert: {
          added_by?: string | null
          class_id?: string | null
          created_at?: string
          id?: string
          nickname: string
          student_id: string
        }
        Update: {
          added_by?: string | null
          class_id?: string | null
          created_at?: string
          id?: string
          nickname?: string
          student_id?: string
        }
        Relationships: []
      }
      student_points: {
        Row: {
          class_id: string
          created_at: string
          homework_points: number
          id: string
          month: string
          participation_points: number
          reading_theory_points: number
          student_id: string
          total_points: number | null
          updated_at: string
          vocabulary_quiz_points: number
        }
        Insert: {
          class_id: string
          created_at?: string
          homework_points?: number
          id?: string
          month: string
          participation_points?: number
          reading_theory_points?: number
          student_id: string
          total_points?: number | null
          updated_at?: string
          vocabulary_quiz_points?: number
        }
        Update: {
          class_id?: string
          created_at?: string
          homework_points?: number
          id?: string
          month?: string
          participation_points?: number
          reading_theory_points?: number
          student_id?: string
          total_points?: number | null
          updated_at?: string
          vocabulary_quiz_points?: number
        }
        Relationships: [
          {
            foreignKeyName: "student_points_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_points_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_reports: {
        Row: {
          class_id: string | null
          created_at: string
          error_message: string | null
          generated_by: string
          id: string
          model: string | null
          narrative: string | null
          period_end: string | null
          period_start: string | null
          published: boolean
          report: Json | null
          source_counts: Json | null
          status: string
          student_id: string
        }
        Insert: {
          class_id?: string | null
          created_at?: string
          error_message?: string | null
          generated_by: string
          id?: string
          model?: string | null
          narrative?: string | null
          period_end?: string | null
          period_start?: string | null
          published?: boolean
          report?: Json | null
          source_counts?: Json | null
          status?: string
          student_id: string
        }
        Update: {
          class_id?: string | null
          created_at?: string
          error_message?: string | null
          generated_by?: string
          id?: string
          model?: string | null
          narrative?: string | null
          period_end?: string | null
          period_start?: string | null
          published?: boolean
          report?: Json | null
          source_counts?: Json | null
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_reports_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_reports_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_standardized_tests: {
        Row: {
          certificate_ref: string | null
          cefr_level: string
          created_at: string
          id: string
          notes: string | null
          overall_score: number | null
          recorded_by: string
          score_label: string | null
          skill_scores: Json
          student_id: string
          test_date: string
          test_name: string
          updated_at: string
        }
        Insert: {
          certificate_ref?: string | null
          cefr_level: string
          created_at?: string
          id?: string
          notes?: string | null
          overall_score?: number | null
          recorded_by?: string
          score_label?: string | null
          skill_scores?: Json
          student_id: string
          test_date: string
          test_name: string
          updated_at?: string
        }
        Update: {
          certificate_ref?: string | null
          cefr_level?: string
          created_at?: string
          id?: string
          notes?: string | null
          overall_score?: number | null
          recorded_by?: string
          score_label?: string | null
          skill_scores?: Json
          student_id?: string
          test_date?: string
          test_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_standardized_tests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_vocabulary_entries: {
        Row: {
          cefr: string | null
          class_id: string | null
          created_at: string
          definition_en: string | null
          definition_vi: string | null
          enrichment: Json | null
          id: string
          image_url: string | null
          last_reviewed_at: string | null
          mastery_level: number
          next_review_date: string
          root_word: string
          student_id: string | null
          times_correct: number
          times_reviewed: number
          updated_at: string
          user_examples: Json
          user_id: string
          word: string
        }
        Insert: {
          cefr?: string | null
          class_id?: string | null
          created_at?: string
          definition_en?: string | null
          definition_vi?: string | null
          enrichment?: Json | null
          id?: string
          image_url?: string | null
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_date?: string
          root_word: string
          student_id?: string | null
          times_correct?: number
          times_reviewed?: number
          updated_at?: string
          user_examples?: Json
          user_id: string
          word: string
        }
        Update: {
          cefr?: string | null
          class_id?: string | null
          created_at?: string
          definition_en?: string | null
          definition_vi?: string | null
          enrichment?: Json | null
          id?: string
          image_url?: string | null
          last_reviewed_at?: string | null
          mastery_level?: number
          next_review_date?: string
          root_word?: string
          student_id?: string | null
          times_correct?: number
          times_reviewed?: number
          updated_at?: string
          user_examples?: Json
          user_id?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_vocabulary_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_vocabulary_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_work: {
        Row: {
          ai_feedback: string | null
          approved_at: string | null
          approved_by: string | null
          class_id: string | null
          created_at: string
          detected_student_name: string | null
          error_message: string | null
          external_url: string | null
          id: string
          is_teamwork: boolean
          match_confidence: number | null
          member_student_ids: string[]
          mime_type: string | null
          ocr_confidence: number | null
          ocr_text: string | null
          original_filename: string | null
          status: string
          storage_path: string | null
          student_id: string | null
          teacher_notes: string | null
          updated_at: string
          uploaded_by: string
          workflow: string
        }
        Insert: {
          ai_feedback?: string | null
          approved_at?: string | null
          approved_by?: string | null
          class_id?: string | null
          created_at?: string
          detected_student_name?: string | null
          error_message?: string | null
          external_url?: string | null
          id?: string
          is_teamwork?: boolean
          match_confidence?: number | null
          member_student_ids?: string[]
          mime_type?: string | null
          ocr_confidence?: number | null
          ocr_text?: string | null
          original_filename?: string | null
          status?: string
          storage_path?: string | null
          student_id?: string | null
          teacher_notes?: string | null
          updated_at?: string
          uploaded_by: string
          workflow?: string
        }
        Update: {
          ai_feedback?: string | null
          approved_at?: string | null
          approved_by?: string | null
          class_id?: string | null
          created_at?: string
          detected_student_name?: string | null
          error_message?: string | null
          external_url?: string | null
          id?: string
          is_teamwork?: boolean
          match_confidence?: number | null
          member_student_ids?: string[]
          mime_type?: string | null
          ocr_confidence?: number | null
          ocr_text?: string | null
          original_filename?: string | null
          status?: string
          storage_path?: string | null
          student_id?: string | null
          teacher_notes?: string | null
          updated_at?: string
          uploaded_by?: string
          workflow?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_work_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_work_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_work_ai_drafts: {
        Row: {
          feedback: string
          generated_at: string
          generated_by: string | null
          source: string
          work_id: string
        }
        Insert: {
          feedback: string
          generated_at?: string
          generated_by?: string | null
          source?: string
          work_id: string
        }
        Update: {
          feedback?: string
          generated_at?: string
          generated_by?: string | null
          source?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_work_ai_drafts_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: true
            referencedRelation: "student_work"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          avatar_url: string | null
          cash_on_hand: number
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          deactivated_at: string | null
          email: string | null
          family_id: string | null
          full_name: string
          has_synthetic_login: boolean
          id: string
          is_active: boolean
          linked_user_id: string | null
          migration_completed_at: string | null
          notes: string | null
          phone: string | null
          secondary_user_id: string | null
          sibling_discount_from: string | null
          status_message: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          avatar_url?: string | null
          cash_on_hand?: number
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deactivated_at?: string | null
          email?: string | null
          family_id?: string | null
          full_name: string
          has_synthetic_login?: boolean
          id?: string
          is_active?: boolean
          linked_user_id?: string | null
          migration_completed_at?: string | null
          notes?: string | null
          phone?: string | null
          secondary_user_id?: string | null
          sibling_discount_from?: string | null
          status_message?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          avatar_url?: string | null
          cash_on_hand?: number
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          deactivated_at?: string | null
          email?: string | null
          family_id?: string | null
          full_name?: string
          has_synthetic_login?: boolean
          id?: string
          is_active?: boolean
          linked_user_id?: string | null
          migration_completed_at?: string | null
          notes?: string | null
          phone?: string | null
          secondary_user_id?: string | null
          sibling_discount_from?: string | null
          status_message?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "students_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_linked_user_id_fkey"
            columns: ["linked_user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_banking_info: {
        Row: {
          account_holder_name: string
          account_number: string
          bank_name: string
          branch_name: string | null
          created_at: string
          created_by: string | null
          id: string
          swift_code: string | null
          teacher_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_holder_name: string
          account_number: string
          bank_name: string
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          swift_code?: string | null
          teacher_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_holder_name?: string
          account_number?: string
          bank_name?: string
          branch_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          swift_code?: string | null
          teacher_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teacher_banking_info_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: true
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_flipbooks: {
        Row: {
          class_id: string | null
          created_at: string
          id: string
          teacher_id: string
          title: string
          updated_at: string
          url: string
        }
        Insert: {
          class_id?: string | null
          created_at?: string
          id?: string
          teacher_id: string
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          class_id?: string | null
          created_at?: string
          id?: string
          teacher_id?: string
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_flipbooks_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_flipbooks_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          hourly_rate_vnd: number
          id: string
          is_active: boolean
          pay_rate_type: string
          per_session_rate_vnd: number
          phone: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          hourly_rate_vnd?: number
          id?: string
          is_active?: boolean
          pay_rate_type?: string
          per_session_rate_vnd?: number
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          hourly_rate_vnd?: number
          id?: string
          is_active?: boolean
          pay_rate_type?: string
          per_session_rate_vnd?: number
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teachers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teachers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      teaching_assistants: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          hourly_rate_vnd: number
          id: string
          is_active: boolean
          pay_rate_type: string
          per_session_rate_vnd: number
          phone: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          hourly_rate_vnd?: number
          id?: string
          is_active?: boolean
          pay_rate_type?: string
          per_session_rate_vnd?: number
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          hourly_rate_vnd?: number
          id?: string
          is_active?: boolean
          pay_rate_type?: string
          per_session_rate_vnd?: number
          phone?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      transcript_point_suggestions: {
        Row: {
          applied_at: string | null
          applied_by: string | null
          attendance_status: string
          class_id: string
          created_at: string
          id: string
          point_transaction_ref: string | null
          points: number
          quote: string
          reason: string | null
          speaker_label: string
          status: string
          student_id: string | null
          transcript_id: string
        }
        Insert: {
          applied_at?: string | null
          applied_by?: string | null
          attendance_status?: string
          class_id: string
          created_at?: string
          id?: string
          point_transaction_ref?: string | null
          points: number
          quote: string
          reason?: string | null
          speaker_label: string
          status?: string
          student_id?: string | null
          transcript_id: string
        }
        Update: {
          applied_at?: string | null
          applied_by?: string | null
          attendance_status?: string
          class_id?: string
          created_at?: string
          id?: string
          point_transaction_ref?: string | null
          points?: number
          quote?: string
          reason?: string | null
          speaker_label?: string
          status?: string
          student_id?: string | null
          transcript_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcript_point_suggestions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_point_suggestions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_point_suggestions_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "class_transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      transcript_speaker_metrics: {
        Row: {
          avg_utterance_length: number | null
          cefr_estimate: string | null
          class_id: string
          contribution: string | null
          created_at: string
          edited_by_teacher: boolean
          errors_count: number
          highlights: Json | null
          id: string
          is_teacher: boolean
          participation_share: number | null
          questions_asked: number
          recommendation: string | null
          speaker_label: string
          student_id: string | null
          teacher_feedback: string | null
          transcript_id: string
          utterance_count: number
          vocabulary_richness: number | null
          word_count: number
        }
        Insert: {
          avg_utterance_length?: number | null
          cefr_estimate?: string | null
          class_id: string
          contribution?: string | null
          created_at?: string
          edited_by_teacher?: boolean
          errors_count?: number
          highlights?: Json | null
          id?: string
          is_teacher?: boolean
          participation_share?: number | null
          questions_asked?: number
          recommendation?: string | null
          speaker_label: string
          student_id?: string | null
          teacher_feedback?: string | null
          transcript_id: string
          utterance_count?: number
          vocabulary_richness?: number | null
          word_count?: number
        }
        Update: {
          avg_utterance_length?: number | null
          cefr_estimate?: string | null
          class_id?: string
          contribution?: string | null
          created_at?: string
          edited_by_teacher?: boolean
          errors_count?: number
          highlights?: Json | null
          id?: string
          is_teacher?: boolean
          participation_share?: number | null
          questions_asked?: number
          recommendation?: string | null
          speaker_label?: string
          student_id?: string | null
          teacher_feedback?: string | null
          transcript_id?: string
          utterance_count?: number
          vocabulary_richness?: number | null
          word_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "transcript_speaker_metrics_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_speaker_metrics_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transcript_speaker_metrics_transcript_id_fkey"
            columns: ["transcript_id"]
            isOneToOne: false
            referencedRelation: "class_transcripts"
            referencedColumns: ["id"]
          },
        ]
      }
      tuition_review_sessions: {
        Row: {
          ended_at: string | null
          id: string
          month: string
          reviewer_id: string | null
          started_at: string | null
          students_adjusted: number | null
          students_confirmed: number | null
          students_reviewed: number | null
        }
        Insert: {
          ended_at?: string | null
          id?: string
          month: string
          reviewer_id?: string | null
          started_at?: string | null
          students_adjusted?: number | null
          students_confirmed?: number | null
          students_reviewed?: number | null
        }
        Update: {
          ended_at?: string | null
          id?: string
          month?: string
          reviewer_id?: string | null
          started_at?: string | null
          students_adjusted?: number | null
          students_confirmed?: number | null
          students_reviewed?: number | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      video_analyses: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          cefr_assessment_id: string | null
          cefr_estimate: string | null
          confidence: number | null
          created_at: string
          criteria_scores: Json
          feedback_parent: string | null
          feedback_student: string | null
          final_criteria: Json | null
          final_feedback_parent: string | null
          final_feedback_student: string | null
          final_gaps: Json | null
          final_grade: string | null
          final_score: number | null
          focus_points: Json
          gaps: Json
          models: Json | null
          overall_score: number | null
          skill_assessment_id: string | null
          strengths: Json
          suggested_grade: string | null
          teacher_attention: string | null
          transcript: string | null
          transcript_segments: Json | null
          updated_at: string
          video_submission_id: string
          visual_notes: Json | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          cefr_assessment_id?: string | null
          cefr_estimate?: string | null
          confidence?: number | null
          created_at?: string
          criteria_scores?: Json
          feedback_parent?: string | null
          feedback_student?: string | null
          final_criteria?: Json | null
          final_feedback_parent?: string | null
          final_feedback_student?: string | null
          final_gaps?: Json | null
          final_grade?: string | null
          final_score?: number | null
          focus_points?: Json
          gaps?: Json
          models?: Json | null
          overall_score?: number | null
          skill_assessment_id?: string | null
          strengths?: Json
          suggested_grade?: string | null
          teacher_attention?: string | null
          transcript?: string | null
          transcript_segments?: Json | null
          updated_at?: string
          video_submission_id: string
          visual_notes?: Json | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          cefr_assessment_id?: string | null
          cefr_estimate?: string | null
          confidence?: number | null
          created_at?: string
          criteria_scores?: Json
          feedback_parent?: string | null
          feedback_student?: string | null
          final_criteria?: Json | null
          final_feedback_parent?: string | null
          final_feedback_student?: string | null
          final_gaps?: Json | null
          final_grade?: string | null
          final_score?: number | null
          focus_points?: Json
          gaps?: Json
          models?: Json | null
          overall_score?: number | null
          skill_assessment_id?: string | null
          strengths?: Json
          suggested_grade?: string | null
          teacher_attention?: string | null
          transcript?: string | null
          transcript_segments?: Json | null
          updated_at?: string
          video_submission_id?: string
          visual_notes?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "video_analyses_video_submission_id_fkey"
            columns: ["video_submission_id"]
            isOneToOne: true
            referencedRelation: "video_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      video_homework_rubrics: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          criteria: Json
          generated_by_ai: boolean
          grade_band: string | null
          homework_id: string
          kid_summary: string | null
          status: string
          target_grammar: string[]
          target_vocabulary: string[]
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          criteria?: Json
          generated_by_ai?: boolean
          grade_band?: string | null
          homework_id: string
          kid_summary?: string | null
          status?: string
          target_grammar?: string[]
          target_vocabulary?: string[]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          criteria?: Json
          generated_by_ai?: boolean
          grade_band?: string | null
          homework_id?: string
          kid_summary?: string | null
          status?: string
          target_grammar?: string[]
          target_vocabulary?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_homework_rubrics_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: true
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
        ]
      }
      video_parent_links: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          revoked_at: string | null
          student_id: string
          token: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          student_id: string
          token?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          student_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_parent_links_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      video_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          reactor_student_id: string
          video_submission_id: string
        }
        Insert: {
          created_at?: string
          emoji?: string
          id?: string
          reactor_student_id: string
          video_submission_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          reactor_student_id?: string
          video_submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_reactions_reactor_student_id_fkey"
            columns: ["reactor_student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_reactions_video_submission_id_fkey"
            columns: ["video_submission_id"]
            isOneToOne: false
            referencedRelation: "video_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      video_submissions: {
        Row: {
          analysis_runs: number
          analysis_take_runs: number
          attempt: number
          audio_mime: string | null
          audio_path: string | null
          class_id: string
          created_at: string
          duration_seconds: number | null
          error: string | null
          frame_paths: string[]
          homework_id: string
          homework_submission_id: string | null
          id: string
          processed_at: string | null
          processing_stage: string | null
          pronunciation: Json | null
          share_with_class: boolean
          size_bytes: number | null
          status: string
          student_id: string
          submitted_at: string
          submitted_by: string | null
          teacher_note: string | null
          updated_at: string
          video_mime: string | null
          video_path: string
        }
        Insert: {
          analysis_runs?: number
          analysis_take_runs?: number
          attempt?: number
          audio_mime?: string | null
          audio_path?: string | null
          class_id: string
          created_at?: string
          duration_seconds?: number | null
          error?: string | null
          frame_paths?: string[]
          homework_id: string
          homework_submission_id?: string | null
          id?: string
          processed_at?: string | null
          processing_stage?: string | null
          pronunciation?: Json | null
          share_with_class?: boolean
          size_bytes?: number | null
          status?: string
          student_id: string
          submitted_at?: string
          submitted_by?: string | null
          teacher_note?: string | null
          updated_at?: string
          video_mime?: string | null
          video_path: string
        }
        Update: {
          analysis_runs?: number
          analysis_take_runs?: number
          attempt?: number
          audio_mime?: string | null
          audio_path?: string | null
          class_id?: string
          created_at?: string
          duration_seconds?: number | null
          error?: string | null
          frame_paths?: string[]
          homework_id?: string
          homework_submission_id?: string | null
          id?: string
          processed_at?: string | null
          processing_stage?: string | null
          pronunciation?: Json | null
          share_with_class?: boolean
          size_bytes?: number | null
          status?: string
          student_id?: string
          submitted_at?: string
          submitted_by?: string | null
          teacher_note?: string | null
          updated_at?: string
          video_mime?: string | null
          video_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_submissions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_submissions_homework_submission_id_fkey"
            columns: ["homework_submission_id"]
            isOneToOne: false
            referencedRelation: "homework_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_activity_log: {
        Row: {
          activity_type: string
          class_id: string | null
          created_at: string
          id: string
          points_awarded: number
          student_id: string | null
          user_id: string
          word: string | null
        }
        Insert: {
          activity_type: string
          class_id?: string | null
          created_at?: string
          id?: string
          points_awarded?: number
          student_id?: string | null
          user_id: string
          word?: string | null
        }
        Update: {
          activity_type?: string
          class_id?: string | null
          created_at?: string
          id?: string
          points_awarded?: number
          student_id?: string | null
          user_id?: string
          word?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vocab_activity_log_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vocab_activity_log_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_cache: {
        Row: {
          created_at: string | null
          id: string
          image_urls: Json | null
          payload: Json
          root_word: string | null
          word: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          image_urls?: Json | null
          payload: Json
          root_word?: string | null
          word: string
        }
        Update: {
          created_at?: string | null
          id?: string
          image_urls?: Json | null
          payload?: Json
          root_word?: string | null
          word?: string
        }
        Relationships: []
      }
      vocab_image_cache: {
        Row: {
          counts: Json | null
          created_at: string
          expires_at: string
          hit_count: number
          images: Json
          query: string
          updated_at: string
        }
        Insert: {
          counts?: Json | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          images: Json
          query: string
          updated_at?: string
        }
        Update: {
          counts?: Json | null
          created_at?: string
          expires_at?: string
          hit_count?: number
          images?: Json
          query?: string
          updated_at?: string
        }
        Relationships: []
      }
      xp_settings: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          points: number
          setting_key: string
          setting_name: string
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          points?: number
          setting_key: string
          setting_name: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          points?: number
          setting_key?: string
          setting_name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_projected_base: {
        Row: {
          month_start: string | null
          projected_base: number | null
          projected_sessions: number | null
          student_id: string | null
          ym: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _attendance_seed_for_class_dates: {
        Args: { p_class: string; p_from: string; p_to: string }
        Returns: undefined
      }
      ai_action_apply: {
        Args: { p_instruction: string; p_plan: Json; p_proposal_id: string }
        Returns: Json
      }
      ai_action_mark_reviewed: {
        Args: { p_action_id: string }
        Returns: undefined
      }
      ai_action_preview: { Args: { p_plan: Json }; Returns: Json }
      ai_action_undo: { Args: { p_action_id: string }; Returns: Json }
      ai_actions_list: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          created_by_me: boolean
          created_by_name: string
          id: string
          instruction: string
          nudges: Json
          reviewed_at: string
          status: string
          student_exists: boolean
          student_id: string
          summary: Json
          undone_at: string
          undone_by_name: string
        }[]
      }
      ai_date_label: { Args: { p: string }; Returns: string }
      ai_month_closed: { Args: { p_month: string }; Returns: boolean }
      ai_month_label: { Args: { p: string }; Returns: string }
      ai_plan_check: { Args: { p_plan: Json }; Returns: Json }
      ai_student_activity: { Args: { p_student: string }; Returns: string[] }
      ai_try_date: { Args: { p: string }; Returns: string }
      ai_try_uuid: { Args: { p: string }; Returns: string }
      ai_unknown_keys: {
        Args: { allowed: string[]; p: Json }
        Returns: string[]
      }
      ai_vnd: { Args: { p: number }; Returns: string }
      ai_whole: { Args: { hi: number; lo: number; p: Json }; Returns: number }
      approve_video_feedback: {
        Args: {
          p_award_points?: boolean
          p_feedback_parent?: string
          p_feedback_student: string
          p_gaps?: Json
          p_grade: string
          p_score: number
          p_video_submission: string
        }
        Returns: Json
      }
      archive_and_reset_monthly_leaderboard: {
        Args: { target_month: string }
        Returns: {
          archived_count: number
          reset_count: number
        }[]
      }
      assert_job_lock: {
        Args: { p_job: string; p_month: string }
        Returns: boolean
      }
      assistant_rate_on: {
        Args: { p_assistant_id: string; p_date: string }
        Returns: Json
      }
      award_homework_points: {
        Args: {
          p_grade?: string
          p_homework: string
          p_points: number
          p_student: string
        }
        Returns: string
      }
      can_manage_video_parent_link: {
        Args: { p_student: string }
        Returns: boolean
      }
      can_read_student_work_file: { Args: { _path: string }; Returns: boolean }
      can_upload_homework_video: { Args: { p_name: string }; Returns: boolean }
      can_view_class_video_wall: { Args: { p_class: string }; Returns: boolean }
      can_view_classmate: {
        Args: { student_id_to_view: string; viewer_user_id: string }
        Returns: boolean
      }
      can_view_enrollment: {
        Args: { _class_id: string; _student_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_family: {
        Args: { family_id: string; user_id: string }
        Returns: boolean
      }
      can_view_homework_video: { Args: { p_name: string }; Returns: boolean }
      can_view_student: {
        Args: { student_id: string; user_id: string }
        Returns: boolean
      }
      can_view_student_in_class: {
        Args: { _student_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_teacher: {
        Args: { _teacher_id: string; _uid: string }
        Returns: boolean
      }
      change_enrollment_days: {
        Args: {
          p_allowed_days: number[]
          p_effective_date: string
          p_enrollment_id: string
        }
        Returns: Json
      }
      check_teacher_availability: {
        Args: {
          p_date: string
          p_end_time: string
          p_exclude_session_id?: string
          p_start_time: string
          p_teacher_id: string
        }
        Returns: boolean
      }
      class_overhead_breakdown: {
        Args: { p_month: string }
        Returns: {
          allocation_mode: string
          category: string
          class_id: string
          class_name: string
          cost_vnd: number
          expenditure_id: string
          frozen: boolean
          memo: string
          share_vnd: number
        }[]
      }
      class_overhead_compute: {
        Args: { p_month: string }
        Returns: {
          class_id: string
          class_name: string
          pool_vnd: number
          sessions_count: number
          share_vnd: number
        }[]
      }
      class_overhead_compute_lines: {
        Args: { p_month: string }
        Returns: {
          allocation_mode: string
          category: string
          class_id: string
          class_name: string
          cost_vnd: number
          expenditure_id: string
          memo: string
          pool_vnd: number
          sessions_count: number
          share_vnd: number
        }[]
      }
      class_overhead_for_month: {
        Args: { p_month: string }
        Returns: {
          class_id: string
          class_name: string
          frozen: boolean
          pool_vnd: number
          sessions_count: number
          share_vnd: number
        }[]
      }
      class_overhead_pool: { Args: { p_month: string }; Returns: number }
      class_overhead_reader: { Args: never; Returns: boolean }
      class_slots_on: {
        Args: { p_class_id: string; p_date: string }
        Returns: Json
      }
      count_vocab_saves_today: { Args: { p_user_id: string }; Returns: number }
      end_enrollment: {
        Args: { p_class_id: string; p_end_date: string; p_student_id: string }
        Returns: Json
      }
      get_class_video_wall: {
        Args: { p_class: string; p_viewer_student?: string }
        Returns: Json
      }
      get_homework_body: { Args: { p_student_id: string; p_homework_id: string }; Returns: Json }
      get_student_homework_list: { Args: { p_student_id: string }; Returns: Json }
      get_student_homeworks: { Args: { p_student_id: string }; Returns: Json }
      get_student_weekly_stats: {
        Args: { p_student_id: string; p_week_end: string; p_week_start: string }
        Returns: Json
      }
      get_user_role: {
        Args: { user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_video_homework_for_student: {
        Args: { p_homework: string; p_student: string }
        Returns: Json
      }
      get_video_progress: { Args: { p_student: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      homework_video_path_ids: {
        Args: { p_name: string }
        Returns: Record<string, unknown>
      }
      is_enrolled_in_class: {
        Args: { _class_id: string; _user_id: string }
        Returns: boolean
      }
      is_journal_member: {
        Args: { _journal_id: string; _user_id: string }
        Returns: boolean
      }
      is_journal_owner: {
        Args: { _journal_id: string; _user_id: string }
        Returns: boolean
      }
      is_linked_student: {
        Args: { _student_id: string; _user_id: string }
        Returns: boolean
      }
      is_payroll_expenditure: {
        Args: { p_category: string; p_source_kind: string }
        Returns: boolean
      }
      is_staff_member: { Args: { _uid: string }; Returns: boolean }
      is_student_enrolled_in_class: {
        Args: { class_id_check: string; user_id: string }
        Returns: boolean
      }
      is_teacher_of_class: {
        Args: { class_id: string; user_id: string }
        Returns: boolean
      }
      language_support_family_can_read: {
        Args: { p_set: string }
        Returns: boolean
      }
      language_support_staff_can_read: {
        Args: { p_set: string }
        Returns: boolean
      }
      language_support_staff_for_class: {
        Args: { p_class: string }
        Returns: boolean
      }
      lesson_highlights_decide: {
        Args: { p_approve?: string[]; p_remove?: string[]; p_session: string }
        Returns: Json
      }
      lesson_highlights_live_queue: {
        Args: never
        Returns: {
          class_id: string
          ended_at: string | null
          lesson_ends_at: string
          lesson_starts_at: string
          pre_start_ms: number
          recording_id: string
          run_status: string | null
          session_date: string
          session_id: string
          started_at: string
          status: string
        }[]
      }
      lesson_highlights_may_continue: {
        Args: { p_recording: string }
        Returns: string
      }
      modify_enrollment_transfer: {
        Args: {
          p_effective_date: string
          p_new_class_id: string
          p_old_class_id: string
          p_student_id: string
        }
        Returns: Json
      }
      normalize_session_statuses: { Args: { p_month: string }; Returns: Json }
      pause_enrollment: {
        Args: {
          p_class_id: string
          p_from_date: string
          p_memo?: string
          p_student_id: string
          p_to_date: string
        }
        Returns: Json
      }
      payroll_month_is_locked: { Args: { p_month: string }; Returns: boolean }
      post_sibling_retro_credit: {
        Args: {
          p_amount: number
          p_memo: string
          p_month: string
          p_student_id: string
        }
        Returns: undefined
      }
      prune_admin_auth_state: { Args: never; Returns: undefined }
      recompute_student_points: {
        Args: { p_class: string; p_month: string; p_student: string }
        Returns: undefined
      }
      refresh_invoice_carry: {
        Args: { p_student_id: string }
        Returns: undefined
      }
      return_video_for_rerecord: {
        Args: { p_note: string; p_video_submission: string }
        Returns: undefined
      }
      revert_invalid_held_sessions: {
        Args: { p_month: string; p_now: string; p_today: string }
        Returns: Json
      }
      set_lesson_child_taps: {
        Args: { p_session: string; p_student: string; p_taps: Json }
        Returns: Json
      }
      stars_sync__acting_teacher: {
        Args: {
          p_class_name: string
          p_default_teacher: string
          p_map: Database["public"]["Tables"]["stars_class_map"]["Row"]
        }
        Returns: Record<string, unknown>
      }
      stars_sync__apply_event: {
        Args: { p_event: Json; p_now: string }
        Returns: Json
      }
      stars_sync__apply_homework_event: {
        Args: { p_event: Json; p_now: string }
        Returns: Json
      }
      stars_sync__award_grade: {
        Args: {
          p_date: string
          p_grade: string
          p_homework: string
          p_points: number
          p_student: string
          p_teacher: string
        }
        Returns: string
      }
      stars_sync__event_id: { Args: { p_event: Json }; Returns: string }
      stars_sync__made_at: {
        Args: { p_event: Json; p_received: string }
        Returns: string
      }
      stars_sync__newer_mark_exists: {
        Args: {
          p_event: Database["public"]["Tables"]["stars_sync_events"]["Row"]
        }
        Returns: boolean
      }
      stars_sync__queue_mark_effects: {
        Args: {
          p_class: string
          p_date: string
          p_session: string
          p_status: string
          p_student: string
        }
        Returns: undefined
      }
      stars_sync__queue_tuition: {
        Args: { p_month: string; p_student: string }
        Returns: undefined
      }
      stars_sync__record: {
        Args: {
          p_event: Json
          p_note: string
          p_now: string
          p_outcome: string
          p_ref: Json
        }
        Returns: undefined
      }
      stars_sync__run_one: {
        Args: { p_event: Json; p_now: string }
        Returns: Json
      }
      stars_sync__tally: {
        Args: { p_counts: Json; p_outcome: string }
        Returns: Json
      }
      stars_sync__today: { Args: { p_now: string }; Returns: string }
      stars_sync_apply_page: {
        Args: { p_events: Json; p_next_cursor: number; p_now?: string }
        Returns: Json
      }
      stars_sync_effect_failed: {
        Args: { p_error: string; p_ids: number[] }
        Returns: undefined
      }
      stars_sync_effective_teacher: {
        Args: { p_stars_class: string }
        Returns: string
      }
      stars_sync_effects_done: {
        Args: { p_generations: number[]; p_ids: number[] }
        Returns: number
      }
      stars_sync_finish_run: {
        Args: { p_by: string; p_error: string; p_summary: Json }
        Returns: undefined
      }
      stars_sync_is_pending: { Args: { p_outcome: string }; Returns: boolean }
      stars_sync_readiness: {
        Args: never
        Returns: {
          can_sync: boolean
          class_id: string
          class_name: string
          detail: string
          map_enabled: boolean
          stars_class_id: string
          status: string
          teacher_has_login: boolean
          teacher_has_role: boolean
          teacher_id: string
          teacher_is_active: boolean
          teacher_name: string
          via_roster: boolean
        }[]
      }
      stars_sync_resolve_conflict: {
        Args: { p_conflict_id: string; p_resolution: string }
        Returns: undefined
      }
      stars_sync_retry_pending: {
        Args: { p_limit?: number; p_now?: string }
        Returns: Json
      }
      stars_sync_status: { Args: never; Returns: Json }
      stars_sync_tick: { Args: never; Returns: number }
      stars_sync_try_lock: {
        Args: { p_ttl_seconds?: number }
        Returns: boolean
      }
      student_enrolled_on: {
        Args: { p_class: string; p_date: string; p_student: string }
        Returns: boolean
      }
      teacher_rate_on: {
        Args: { p_date: string; p_teacher_id: string }
        Returns: Json
      }
      toggle_video_heart: {
        Args: { p_student: string; p_video: string }
        Returns: boolean
      }
      video_staff_for_class: { Args: { p_class: string }; Returns: boolean }
    }
    Enums: {
      account_code: "AR" | "REVENUE" | "DISCOUNT" | "CASH" | "BANK" | "CREDIT"
      app_role: "admin" | "teacher" | "family" | "student"
      discount_cadence: "once" | "monthly"
      discount_type: "percent" | "amount"
      economy_tx_status: "pending" | "approved" | "rejected"
      economy_tx_type: "convert_to_cash" | "spend_cash" | "deposit_cash"
      invoice_status: "draft" | "issued" | "paid" | "partial" | "credit"
      journal_action:
        | "create"
        | "invite"
        | "accept"
        | "update"
        | "leave"
        | "delete"
      journal_member_role: "owner" | "editor" | "viewer"
      journal_member_status: "active" | "invited"
      journal_type: "personal" | "student" | "class" | "collab_student_teacher"
      session_status: "Scheduled" | "Held" | "Canceled"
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
      account_code: ["AR", "REVENUE", "DISCOUNT", "CASH", "BANK", "CREDIT"],
      app_role: ["admin", "teacher", "family", "student"],
      discount_cadence: ["once", "monthly"],
      discount_type: ["percent", "amount"],
      economy_tx_status: ["pending", "approved", "rejected"],
      economy_tx_type: ["convert_to_cash", "spend_cash", "deposit_cash"],
      invoice_status: ["draft", "issued", "paid", "partial", "credit"],
      journal_action: [
        "create",
        "invite",
        "accept",
        "update",
        "leave",
        "delete",
      ],
      journal_member_role: ["owner", "editor", "viewer"],
      journal_member_status: ["active", "invited"],
      journal_type: ["personal", "student", "class", "collab_student_teacher"],
      session_status: ["Scheduled", "Held", "Canceled"],
    },
  },
} as const
