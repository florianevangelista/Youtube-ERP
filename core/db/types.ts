
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ab_tests": {
                  Row: {
                    "brand_id": string,"content_item_id": string | null,"created_at": string,"id": string,"kind": string,"outcome": string | null,"recorded_at": string,"result": Json | null,"rule_ids": (string)[],"variants": NonNullable<Json>,"video_id": string | null,"winner": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"content_item_id"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"outcome"?: string | null,"recorded_at"?: string,"result"?: Json | null,"rule_ids"?: (string)[],"variants"?: NonNullable<Json>,"video_id"?: string | null,"winner"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"content_item_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"outcome"?: string | null,"recorded_at"?: string,"result"?: Json | null,"rule_ids"?: (string)[],"variants"?: NonNullable<Json>,"video_id"?: string | null,"winner"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ab_tests_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ab_tests_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ab_tests_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"account_daily_metrics": {
                  Row: {
                    "brand_id": string,"day": string,"engaged_views": number | null,"fetched_at": string,"followers": number | null,"id": string,"platform_account_id": string,"reach": number | null,"subscribers_gained": number | null,"subscribers_lost": number | null,"views": number | null,"watch_time_minutes": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"day": string,"engaged_views"?: number | null,"fetched_at"?: string,"followers"?: number | null,"id"?: string,"platform_account_id": string,"reach"?: number | null,"subscribers_gained"?: number | null,"subscribers_lost"?: number | null,"views"?: number | null,"watch_time_minutes"?: number | null
                  }
                  Update: {
                    "brand_id"?: string,"day"?: string,"engaged_views"?: number | null,"fetched_at"?: string,"followers"?: number | null,"id"?: string,"platform_account_id"?: string,"reach"?: number | null,"subscribers_gained"?: number | null,"subscribers_lost"?: number | null,"views"?: number | null,"watch_time_minutes"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_daily_metrics_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "account_daily_metrics_platform_account_id_fkey"
      columns: ["platform_account_id"]
isOneToOne: false
      referencedRelation: "platform_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"alerts": {
                  Row: {
                    "body": string,"brand_id": string | null,"created_at": string,"dedupe_key": string | null,"id": string,"kind": string,"payload": NonNullable<Json>,"resolved_at": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"brand_id"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind": string,"payload"?: NonNullable<Json>,"resolved_at"?: string | null,"title": string
                  }
                  Update: {
                    "body"?: string,"brand_id"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"resolved_at"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "alerts_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"api_usage": {
                  Row: {
                    "calls": number,"day": string,"key": string,"units": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calls"?: number,"day": string,"key": string,"units"?: number,"updated_at"?: string
                  }
                  Update: {
                    "calls"?: number,"day"?: string,"key"?: string,"units"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"app_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"app_config": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"baselines": {
                  Row: {
                    "age_point": string,"channel_id": string,"computed_at": string,"format": string,"id": string,"median_views": number | null,"metric": string,"n_videos": number,"p90_views": number | null,"platform": string,"view_era": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_point": string,"channel_id": string,"computed_at"?: string,"format": string,"id"?: string,"median_views"?: number | null,"metric"?: string,"n_videos"?: number,"p90_views"?: number | null,"platform": string,"view_era"?: string | null
                  }
                  Update: {
                    "age_point"?: string,"channel_id"?: string,"computed_at"?: string,"format"?: string,"id"?: string,"median_views"?: number | null,"metric"?: string,"n_videos"?: number,"p90_views"?: number | null,"platform"?: string,"view_era"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "baselines_channel_id_fkey"
      columns: ["channel_id"]
isOneToOne: false
      referencedRelation: "source_channels"
      referencedColumns: ["id"]
    }
                  ]
                },"brand_members": {
                  Row: {
                    "brand_id": string,"created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brand_members_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "created_at": string,"id": string,"language": string,"name": string,"niche_description": string,"niche_embedding": string | null,"settings": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"language"?: string,"name": string,"niche_description"?: string,"niche_embedding"?: string | null,"settings"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"language"?: string,"name"?: string,"niche_description"?: string,"niche_embedding"?: string | null,"settings"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"content_items": {
                  Row: {
                    "brand_id": string,"brief": NonNullable<Json>,"created_at": string,"format": string,"id": string,"position": number,"status": string,"target_platforms": (string)[],"topic_opportunity_id": string | null,"updated_at": string,"working_title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"brief"?: NonNullable<Json>,"created_at"?: string,"format"?: string,"id"?: string,"position"?: number,"status"?: string,"target_platforms"?: (string)[],"topic_opportunity_id"?: string | null,"updated_at"?: string,"working_title": string
                  }
                  Update: {
                    "brand_id"?: string,"brief"?: NonNullable<Json>,"created_at"?: string,"format"?: string,"id"?: string,"position"?: number,"status"?: string,"target_platforms"?: (string)[],"topic_opportunity_id"?: string | null,"updated_at"?: string,"working_title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "content_items_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "content_items_topic_opportunity_fk"
      columns: ["topic_opportunity_id"]
isOneToOne: false
      referencedRelation: "topic_opportunities"
      referencedColumns: ["id"]
    }
                  ]
                },"edit_diffs": {
                  Row: {
                    "applied_identity_version": number | null,"brand_id": string,"created_at": string,"diff_summary": NonNullable<Json>,"final_script_id": string,"generated_script_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_identity_version"?: number | null,"brand_id": string,"created_at"?: string,"diff_summary"?: NonNullable<Json>,"final_script_id": string,"generated_script_id": string,"id"?: string
                  }
                  Update: {
                    "applied_identity_version"?: number | null,"brand_id"?: string,"created_at"?: string,"diff_summary"?: NonNullable<Json>,"final_script_id"?: string,"generated_script_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "edit_diffs_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "edit_diffs_final_script_id_fkey"
      columns: ["final_script_id"]
isOneToOne: false
      referencedRelation: "scripts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "edit_diffs_generated_script_id_fkey"
      columns: ["generated_script_id"]
isOneToOne: false
      referencedRelation: "scripts"
      referencedColumns: ["id"]
    }
                  ]
                },"embeddings": {
                  Row: {
                    "brand_id": string | null,"content_hash": string | null,"created_at": string,"entity_id": string,"entity_type": string,"id": string,"kind": string,"model": string,"vector": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"content_hash"?: string | null,"created_at"?: string,"entity_id": string,"entity_type": string,"id"?: string,"kind": string,"model": string,"vector": string
                  }
                  Update: {
                    "brand_id"?: string | null,"content_hash"?: string | null,"created_at"?: string,"entity_id"?: string,"entity_type"?: string,"id"?: string,"kind"?: string,"model"?: string,"vector"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "embeddings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"experiments": {
                  Row: {
                    "brand_id": string,"conclusion": string | null,"created_at": string,"end_at": string | null,"hypothesis": string,"id": string,"platform": string | null,"result": Json | null,"rule_id": string | null,"start_at": string | null,"status": string,"success_criterion": string,"updated_at": string,"variable": string,"variants": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"conclusion"?: string | null,"created_at"?: string,"end_at"?: string | null,"hypothesis": string,"id"?: string,"platform"?: string | null,"result"?: Json | null,"rule_id"?: string | null,"start_at"?: string | null,"status"?: string,"success_criterion"?: string,"updated_at"?: string,"variable": string,"variants"?: NonNullable<Json>
                  }
                  Update: {
                    "brand_id"?: string,"conclusion"?: string | null,"created_at"?: string,"end_at"?: string | null,"hypothesis"?: string,"id"?: string,"platform"?: string | null,"result"?: Json | null,"rule_id"?: string | null,"start_at"?: string | null,"status"?: string,"success_criterion"?: string,"updated_at"?: string,"variable"?: string,"variants"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "experiments_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "experiments_rule_id_fkey"
      columns: ["rule_id"]
isOneToOne: false
      referencedRelation: "learned_rules"
      referencedColumns: ["id"]
    }
                  ]
                },"format_templates": {
                  Row: {
                    "blocks": NonNullable<Json>,"brand_id": string,"created_at": string,"format": string,"id": string,"is_default": boolean,"name": string,"updated_at": string,"words_per_minute": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "blocks"?: NonNullable<Json>,"brand_id": string,"created_at"?: string,"format": string,"id"?: string,"is_default"?: boolean,"name": string,"updated_at"?: string,"words_per_minute"?: number | null
                  }
                  Update: {
                    "blocks"?: NonNullable<Json>,"brand_id"?: string,"created_at"?: string,"format"?: string,"id"?: string,"is_default"?: boolean,"name"?: string,"updated_at"?: string,"words_per_minute"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "format_templates_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"identities": {
                  Row: {
                    "active": boolean,"approved_at": string | null,"brand_id": string,"change_summary": string | null,"created_at": string,"id": string,"kind": string,"origin": string,"profile": NonNullable<Json>,"source_item_ids": (string)[],"status": string,"stylometrics": Json | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"approved_at"?: string | null,"brand_id": string,"change_summary"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"origin"?: string,"profile"?: NonNullable<Json>,"source_item_ids"?: (string)[],"status"?: string,"stylometrics"?: Json | null,"updated_at"?: string,"version": number
                  }
                  Update: {
                    "active"?: boolean,"approved_at"?: string | null,"brand_id"?: string,"change_summary"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"origin"?: string,"profile"?: NonNullable<Json>,"source_item_ids"?: (string)[],"status"?: string,"stylometrics"?: Json | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "identities_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"brand_id": string | null,"created_at": string,"dedupe_key": string | null,"finished_at": string | null,"id": string,"last_error": string | null,"locked_at": string | null,"max_attempts": number,"payload": NonNullable<Json>,"result": Json | null,"run_after": string,"status": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"brand_id"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"result"?: Json | null,"run_after"?: string,"status"?: string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"brand_id"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: string,"last_error"?: string | null,"locked_at"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"result"?: Json | null,"run_after"?: string,"status"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"learned_rules": {
                  Row: {
                    "blended_effect": number | null,"brand_id": string,"ci_high": number | null,"ci_low": number | null,"confidence": string,"created_at": string,"evidence": NonNullable<Json>,"format": string | null,"id": string,"metric": string | null,"niche_channels": number,"niche_effect": number | null,"niche_n": number,"own_effect": number | null,"own_n": number,"platform": string | null,"scope": string,"source": string,"statement": string,"status": string,"trait_key": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blended_effect"?: number | null,"brand_id": string,"ci_high"?: number | null,"ci_low"?: number | null,"confidence"?: string,"created_at"?: string,"evidence"?: NonNullable<Json>,"format"?: string | null,"id"?: string,"metric"?: string | null,"niche_channels"?: number,"niche_effect"?: number | null,"niche_n"?: number,"own_effect"?: number | null,"own_n"?: number,"platform"?: string | null,"scope": string,"source"?: string,"statement": string,"status"?: string,"trait_key"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "blended_effect"?: number | null,"brand_id"?: string,"ci_high"?: number | null,"ci_low"?: number | null,"confidence"?: string,"created_at"?: string,"evidence"?: NonNullable<Json>,"format"?: string | null,"id"?: string,"metric"?: string | null,"niche_channels"?: number,"niche_effect"?: number | null,"niche_n"?: number,"own_effect"?: number | null,"own_n"?: number,"platform"?: string | null,"scope"?: string,"source"?: string,"statement"?: string,"status"?: string,"trait_key"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learned_rules_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"library_chunks": {
                  Row: {
                    "brand_id": string,"created_at": string,"fts": unknown,"id": string,"library_item_id": string,"position": number,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"fts"?: never,"id"?: string,"library_item_id": string,"position": number,"text": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"fts"?: never,"id"?: string,"library_item_id"?: string,"position"?: number,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_chunks_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_chunks_library_item_id_fkey"
      columns: ["library_item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    }
                  ]
                },"library_imports": {
                  Row: {
                    "attempts": number,"brand_id": string,"created_at": string,"error": string | null,"id": string,"source_url": string,"status": string,"updated_at": string,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"brand_id": string,"created_at"?: string,"error"?: string | null,"id"?: string,"source_url": string,"status"?: string,"updated_at"?: string,"video_id": string
                  }
                  Update: {
                    "attempts"?: number,"brand_id"?: string,"created_at"?: string,"error"?: string | null,"id"?: string,"source_url"?: string,"status"?: string,"updated_at"?: string,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_imports_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_imports_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"library_items": {
                  Row: {
                    "brand_id": string,"content_text": string,"created_at": string,"file_path": string | null,"fts": unknown,"id": string,"import_id": string | null,"index_error": string | null,"index_status": string,"is_winner": boolean,"linked_video_id": string | null,"metadata": NonNullable<Json>,"notes": string,"platform": string | null,"source_url": string | null,"tags": (string)[],"title": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"content_text"?: string,"created_at"?: string,"file_path"?: string | null,"fts"?: never,"id"?: string,"import_id"?: string | null,"index_error"?: string | null,"index_status"?: string,"is_winner"?: boolean,"linked_video_id"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string,"platform"?: string | null,"source_url"?: string | null,"tags"?: (string)[],"title"?: string,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"content_text"?: string,"created_at"?: string,"file_path"?: string | null,"fts"?: never,"id"?: string,"import_id"?: string | null,"index_error"?: string | null,"index_status"?: string,"is_winner"?: boolean,"linked_video_id"?: string | null,"metadata"?: NonNullable<Json>,"notes"?: string,"platform"?: string | null,"source_url"?: string | null,"tags"?: (string)[],"title"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_items_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_import_id_fkey"
      columns: ["import_id"]
isOneToOne: false
      referencedRelation: "library_imports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_linked_video_id_fkey"
      columns: ["linked_video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"llm_calls": {
                  Row: {
                    "attempts": number,"brand_id": string | null,"cache_read_tokens": number,"cache_write_tokens": number,"cost_estimate": number,"created_at": string,"duration_ms": number | null,"error": string | null,"id": string,"input_tokens": number,"model": string,"module": string,"output_tokens": number,"prompt_key": string,"prompt_version": number,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"brand_id"?: string | null,"cache_read_tokens"?: number,"cache_write_tokens"?: number,"cost_estimate"?: number,"created_at"?: string,"duration_ms"?: number | null,"error"?: string | null,"id"?: string,"input_tokens"?: number,"model": string,"module": string,"output_tokens"?: number,"prompt_key": string,"prompt_version": number,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"brand_id"?: string | null,"cache_read_tokens"?: number,"cache_write_tokens"?: number,"cost_estimate"?: number,"created_at"?: string,"duration_ms"?: number | null,"error"?: string | null,"id"?: string,"input_tokens"?: number,"model"?: string,"module"?: string,"output_tokens"?: number,"prompt_key"?: string,"prompt_version"?: number,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "llm_calls_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"oauth_tokens": {
                  Row: {
                    "access_token_enc": string,"created_at": string,"expires_at": string | null,"platform_account_id": string,"refresh_expires_at": string | null,"refresh_token_enc": string | null,"scopes": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token_enc": string,"created_at"?: string,"expires_at"?: string | null,"platform_account_id": string,"refresh_expires_at"?: string | null,"refresh_token_enc"?: string | null,"scopes"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "access_token_enc"?: string,"created_at"?: string,"expires_at"?: string | null,"platform_account_id"?: string,"refresh_expires_at"?: string | null,"refresh_token_enc"?: string | null,"scopes"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "oauth_tokens_platform_account_id_fkey"
      columns: ["platform_account_id"]
isOneToOne: true
      referencedRelation: "platform_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"outlier_scores": {
                  Row: {
                    "age_point": string,"baseline_id": string | null,"computed_at": string,"confidence": string,"engagement_score": number | null,"percentile_in_class": number | null,"score": number,"size_class": string | null,"velocity_score": number | null,"video_id": string,"views_at_age": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "age_point": string,"baseline_id"?: string | null,"computed_at"?: string,"confidence": string,"engagement_score"?: number | null,"percentile_in_class"?: number | null,"score": number,"size_class"?: string | null,"velocity_score"?: number | null,"video_id": string,"views_at_age"?: number | null
                  }
                  Update: {
                    "age_point"?: string,"baseline_id"?: string | null,"computed_at"?: string,"confidence"?: string,"engagement_score"?: number | null,"percentile_in_class"?: number | null,"score"?: number,"size_class"?: string | null,"velocity_score"?: number | null,"video_id"?: string,"views_at_age"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "outlier_scores_baseline_id_fkey"
      columns: ["baseline_id"]
isOneToOne: false
      referencedRelation: "baselines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outlier_scores_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"own_video_metrics": {
                  Row: {
                    "avg_view_duration_s": number | null,"avg_view_pct": number | null,"avg_watch_time_s": number | null,"brand_id": string,"comments": number | null,"created_at": string,"engaged_views": number | null,"fetched_at": string,"full_watch_rate": number | null,"id": string,"impressions": number | null,"impressions_ctr": number | null,"kind": string,"likes": number | null,"period_end": string | null,"period_start": string | null,"reach": number | null,"relative_retention": Json | null,"reposts": number | null,"retention_curve": Json | null,"saves": number | null,"shares": number | null,"skip_rate": number | null,"subscribers_gained": number | null,"total_watch_time_s": number | null,"traffic_sources": Json | null,"video_id": string,"views": number | null,"watch_time_minutes": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avg_view_duration_s"?: number | null,"avg_view_pct"?: number | null,"avg_watch_time_s"?: number | null,"brand_id": string,"comments"?: number | null,"created_at"?: string,"engaged_views"?: number | null,"fetched_at"?: string,"full_watch_rate"?: number | null,"id"?: string,"impressions"?: number | null,"impressions_ctr"?: number | null,"kind"?: string,"likes"?: number | null,"period_end"?: string | null,"period_start"?: string | null,"reach"?: number | null,"relative_retention"?: Json | null,"reposts"?: number | null,"retention_curve"?: Json | null,"saves"?: number | null,"shares"?: number | null,"skip_rate"?: number | null,"subscribers_gained"?: number | null,"total_watch_time_s"?: number | null,"traffic_sources"?: Json | null,"video_id": string,"views"?: number | null,"watch_time_minutes"?: number | null
                  }
                  Update: {
                    "avg_view_duration_s"?: number | null,"avg_view_pct"?: number | null,"avg_watch_time_s"?: number | null,"brand_id"?: string,"comments"?: number | null,"created_at"?: string,"engaged_views"?: number | null,"fetched_at"?: string,"full_watch_rate"?: number | null,"id"?: string,"impressions"?: number | null,"impressions_ctr"?: number | null,"kind"?: string,"likes"?: number | null,"period_end"?: string | null,"period_start"?: string | null,"reach"?: number | null,"relative_retention"?: Json | null,"reposts"?: number | null,"retention_curve"?: Json | null,"saves"?: number | null,"shares"?: number | null,"skip_rate"?: number | null,"subscribers_gained"?: number | null,"total_watch_time_s"?: number | null,"traffic_sources"?: Json | null,"video_id"?: string,"views"?: number | null,"watch_time_minutes"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "own_video_metrics_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "own_video_metrics_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_accounts": {
                  Row: {
                    "account_type": string | null,"auth_method": string,"brand_id": string,"channel_id": string | null,"connected_at": string,"created_at": string,"display_name": string | null,"external_id": string,"handle": string | null,"id": string,"last_synced_at": string | null,"metadata": NonNullable<Json>,"platform": string,"status": string,"status_detail": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type"?: string | null,"auth_method": string,"brand_id": string,"channel_id"?: string | null,"connected_at"?: string,"created_at"?: string,"display_name"?: string | null,"external_id": string,"handle"?: string | null,"id"?: string,"last_synced_at"?: string | null,"metadata"?: NonNullable<Json>,"platform": string,"status"?: string,"status_detail"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_type"?: string | null,"auth_method"?: string,"brand_id"?: string,"channel_id"?: string | null,"connected_at"?: string,"created_at"?: string,"display_name"?: string | null,"external_id"?: string,"handle"?: string | null,"id"?: string,"last_synced_at"?: string | null,"metadata"?: NonNullable<Json>,"platform"?: string,"status"?: string,"status_detail"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_accounts_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "platform_accounts_channel_id_fkey"
      columns: ["channel_id"]
isOneToOne: false
      referencedRelation: "source_channels"
      referencedColumns: ["id"]
    }
                  ]
                },"publications": {
                  Row: {
                    "brand_id": string,"content_item_id": string,"created_at": string,"id": string,"is_trial_reel": boolean,"platform_account_id": string | null,"published_at": string | null,"video_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"content_item_id": string,"created_at"?: string,"id"?: string,"is_trial_reel"?: boolean,"platform_account_id"?: string | null,"published_at"?: string | null,"video_id"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"content_item_id"?: string,"created_at"?: string,"id"?: string,"is_trial_reel"?: boolean,"platform_account_id"?: string | null,"published_at"?: string | null,"video_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publications_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publications_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publications_platform_account_id_fkey"
      columns: ["platform_account_id"]
isOneToOne: false
      referencedRelation: "platform_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publications_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"reports": {
                  Row: {
                    "brand_id": string | null,"content_md": string,"created_at": string,"data": NonNullable<Json>,"id": string,"kind": string,"period_end": string,"period_start": string,"verification": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id"?: string | null,"content_md"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"kind"?: string,"period_end": string,"period_start": string,"verification"?: Json | null
                  }
                  Update: {
                    "brand_id"?: string | null,"content_md"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"kind"?: string,"period_end"?: string,"period_start"?: string,"verification"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"rule_reviews": {
                  Row: {
                    "brand_id": string,"created_at": string,"decided_at": string | null,"decision": string,"id": string,"proposed_status": string,"reason": string,"rule_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"decided_at"?: string | null,"decision"?: string,"id"?: string,"proposed_status": string,"reason"?: string,"rule_id": string
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decision"?: string,"id"?: string,"proposed_status"?: string,"reason"?: string,"rule_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rule_reviews_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rule_reviews_rule_id_fkey"
      columns: ["rule_id"]
isOneToOne: false
      referencedRelation: "learned_rules"
      referencedColumns: ["id"]
    }
                  ]
                },"scripts": {
                  Row: {
                    "brand_id": string,"content_item_id": string,"created_at": string,"critique": Json | null,"id": string,"model": string | null,"origin": string,"prompt_version": number | null,"sections": NonNullable<Json>,"text": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"content_item_id": string,"created_at"?: string,"critique"?: Json | null,"id"?: string,"model"?: string | null,"origin": string,"prompt_version"?: number | null,"sections"?: NonNullable<Json>,"text"?: string,"version": number
                  }
                  Update: {
                    "brand_id"?: string,"content_item_id"?: string,"created_at"?: string,"critique"?: Json | null,"id"?: string,"model"?: string | null,"origin"?: string,"prompt_version"?: number | null,"sections"?: NonNullable<Json>,"text"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "scripts_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scripts_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    }
                  ]
                },"source_channels": {
                  Row: {
                    "avatar_url": string | null,"collect_error": string | null,"created_at": string,"display_name": string | null,"external_id": string,"follower_count": number | null,"handle": string | null,"id": string,"last_collected_at": string | null,"media_count": number | null,"metadata": NonNullable<Json>,"platform": string,"size_class": string | null,"updated_at": string,"uploads_playlist_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"collect_error"?: string | null,"created_at"?: string,"display_name"?: string | null,"external_id": string,"follower_count"?: number | null,"handle"?: string | null,"id"?: string,"last_collected_at"?: string | null,"media_count"?: number | null,"metadata"?: NonNullable<Json>,"platform": string,"size_class"?: string | null,"updated_at"?: string,"uploads_playlist_id"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"collect_error"?: string | null,"created_at"?: string,"display_name"?: string | null,"external_id"?: string,"follower_count"?: number | null,"handle"?: string | null,"id"?: string,"last_collected_at"?: string | null,"media_count"?: number | null,"metadata"?: NonNullable<Json>,"platform"?: string,"size_class"?: string | null,"updated_at"?: string,"uploads_playlist_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"thumbnail_concepts": {
                  Row: {
                    "ab_variant": string | null,"batch_id": string,"brand_id": string,"brief": NonNullable<Json>,"checks": Json | null,"content_item_id": string,"created_at": string,"id": string,"image_path": string | null,"selected": boolean,"sketch_svg": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ab_variant"?: string | null,"batch_id": string,"brand_id": string,"brief": NonNullable<Json>,"checks"?: Json | null,"content_item_id": string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"selected"?: boolean,"sketch_svg"?: string | null
                  }
                  Update: {
                    "ab_variant"?: string | null,"batch_id"?: string,"brand_id"?: string,"brief"?: NonNullable<Json>,"checks"?: Json | null,"content_item_id"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"selected"?: boolean,"sketch_svg"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "thumbnail_concepts_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "thumbnail_concepts_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    }
                  ]
                },"title_candidates": {
                  Row: {
                    "ab_variant": string | null,"batch_id": string,"brand_id": string,"confidence": string | null,"content_item_id": string,"created_at": string,"id": string,"kind": string,"predicted_score": number | null,"promise_kept": boolean | null,"promise_reason": string | null,"rank": number | null,"reject_reason": string | null,"scoring_method": string | null,"selected": boolean,"status": string,"structure": string | null,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ab_variant"?: string | null,"batch_id": string,"brand_id": string,"confidence"?: string | null,"content_item_id": string,"created_at"?: string,"id"?: string,"kind"?: string,"predicted_score"?: number | null,"promise_kept"?: boolean | null,"promise_reason"?: string | null,"rank"?: number | null,"reject_reason"?: string | null,"scoring_method"?: string | null,"selected"?: boolean,"status"?: string,"structure"?: string | null,"text": string
                  }
                  Update: {
                    "ab_variant"?: string | null,"batch_id"?: string,"brand_id"?: string,"confidence"?: string | null,"content_item_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"predicted_score"?: number | null,"promise_kept"?: boolean | null,"promise_reason"?: string | null,"rank"?: number | null,"reject_reason"?: string | null,"scoring_method"?: string | null,"selected"?: boolean,"status"?: string,"structure"?: string | null,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "title_candidates_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "title_candidates_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    }
                  ]
                },"topic_clusters": {
                  Row: {
                    "brand_id": string,"centroid": string | null,"created_at": string,"id": string,"ignored_at": string | null,"label": string,"size": number,"stats": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"centroid"?: string | null,"created_at"?: string,"id"?: string,"ignored_at"?: string | null,"label"?: string,"size"?: number,"stats"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "brand_id"?: string,"centroid"?: string | null,"created_at"?: string,"id"?: string,"ignored_at"?: string | null,"label"?: string,"size"?: number,"stats"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "topic_clusters_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    }
                  ]
                },"topic_opportunities": {
                  Row: {
                    "brand_id": string,"cluster_id": string,"common_traits": Json | null,"components": NonNullable<Json>,"computed_at": string,"evidence_video_ids": (string)[],"id": string,"platform": string,"score": number,"status": string,"suggested_angle": Json | null,"suggested_formats": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"cluster_id": string,"common_traits"?: Json | null,"components"?: NonNullable<Json>,"computed_at"?: string,"evidence_video_ids"?: (string)[],"id"?: string,"platform": string,"score": number,"status"?: string,"suggested_angle"?: Json | null,"suggested_formats"?: (string)[]
                  }
                  Update: {
                    "brand_id"?: string,"cluster_id"?: string,"common_traits"?: Json | null,"components"?: NonNullable<Json>,"computed_at"?: string,"evidence_video_ids"?: (string)[],"id"?: string,"platform"?: string,"score"?: number,"status"?: string,"suggested_angle"?: Json | null,"suggested_formats"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "topic_opportunities_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "topic_opportunities_cluster_id_fkey"
      columns: ["cluster_id"]
isOneToOne: false
      referencedRelation: "topic_clusters"
      referencedColumns: ["id"]
    }
                  ]
                },"tracked_sources": {
                  Row: {
                    "active": boolean,"added_at": string,"brand_id": string,"channel_id": string,"created_at": string,"id": string,"notes": string | null,"origin": string,"platform": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"added_at"?: string,"brand_id": string,"channel_id": string,"created_at"?: string,"id"?: string,"notes"?: string | null,"origin"?: string,"platform": string
                  }
                  Update: {
                    "active"?: boolean,"added_at"?: string,"brand_id"?: string,"channel_id"?: string,"created_at"?: string,"id"?: string,"notes"?: string | null,"origin"?: string,"platform"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tracked_sources_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tracked_sources_channel_id_fkey"
      columns: ["channel_id"]
isOneToOne: false
      referencedRelation: "source_channels"
      referencedColumns: ["id"]
    }
                  ]
                },"video_breakdowns": {
                  Row: {
                    "analysis": NonNullable<Json>,"created_at": string,"has_transcript": boolean,"model": string,"prompt_version": number,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis": NonNullable<Json>,"created_at"?: string,"has_transcript"?: boolean,"model": string,"prompt_version": number,"video_id": string
                  }
                  Update: {
                    "analysis"?: NonNullable<Json>,"created_at"?: string,"has_transcript"?: boolean,"model"?: string,"prompt_version"?: number,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_breakdowns_video_id_fkey"
      columns: ["video_id"]
isOneToOne: true
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"video_features": {
                  Row: {
                    "created_at": string,"features": NonNullable<Json>,"id": string,"model": string,"prompt_version": number,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"features": NonNullable<Json>,"id"?: string,"model": string,"prompt_version": number,"video_id": string
                  }
                  Update: {
                    "created_at"?: string,"features"?: NonNullable<Json>,"id"?: string,"model"?: string,"prompt_version"?: number,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_features_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"video_snapshots": {
                  Row: {
                    "age_hours": number,"captured_at": string,"comments": number | null,"created_at": string,"engaged_views": number | null,"id": string,"likes": number | null,"saves": number | null,"shares": number | null,"video_id": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "age_hours": number,"captured_at"?: string,"comments"?: number | null,"created_at"?: string,"engaged_views"?: number | null,"id"?: string,"likes"?: number | null,"saves"?: number | null,"shares"?: number | null,"video_id": string,"views"?: number
                  }
                  Update: {
                    "age_hours"?: number,"captured_at"?: string,"comments"?: number | null,"created_at"?: string,"engaged_views"?: number | null,"id"?: string,"likes"?: number | null,"saves"?: number | null,"shares"?: number | null,"video_id"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_snapshots_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"video_topics": {
                  Row: {
                    "brand_id": string,"cluster_id": string,"similarity": number,"video_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"cluster_id": string,"similarity": number,"video_id": string
                  }
                  Update: {
                    "brand_id"?: string,"cluster_id"?: string,"similarity"?: number,"video_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_topics_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_topics_cluster_id_fkey"
      columns: ["cluster_id"]
isOneToOne: false
      referencedRelation: "topic_clusters"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "video_topics_video_id_fkey"
      columns: ["video_id"]
isOneToOne: false
      referencedRelation: "videos"
      referencedColumns: ["id"]
    }
                  ]
                },"videos": {
                  Row: {
                    "channel_id": string,"created_at": string,"description": string,"duration_s": number | null,"enriched_at": string | null,"external_id": string,"first_seen_at": string,"format": string,"height": number | null,"id": string,"last_snapshot_at": string | null,"next_snapshot_at": string | null,"permalink": string | null,"platform": string,"platform_account_id": string | null,"published_at": string,"raw": NonNullable<Json>,"source_type": string,"thumbnail_path": string | null,"thumbnail_url": string | null,"title": string,"transcript": string | null,"updated_at": string,"view_era": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "channel_id": string,"created_at"?: string,"description"?: string,"duration_s"?: number | null,"enriched_at"?: string | null,"external_id": string,"first_seen_at"?: string,"format"?: string,"height"?: number | null,"id"?: string,"last_snapshot_at"?: string | null,"next_snapshot_at"?: string | null,"permalink"?: string | null,"platform": string,"platform_account_id"?: string | null,"published_at": string,"raw"?: NonNullable<Json>,"source_type"?: string,"thumbnail_path"?: string | null,"thumbnail_url"?: string | null,"title"?: string,"transcript"?: string | null,"updated_at"?: string,"view_era"?: never,"width"?: number | null
                  }
                  Update: {
                    "channel_id"?: string,"created_at"?: string,"description"?: string,"duration_s"?: number | null,"enriched_at"?: string | null,"external_id"?: string,"first_seen_at"?: string,"format"?: string,"height"?: number | null,"id"?: string,"last_snapshot_at"?: string | null,"next_snapshot_at"?: string | null,"permalink"?: string | null,"platform"?: string,"platform_account_id"?: string | null,"published_at"?: string,"raw"?: NonNullable<Json>,"source_type"?: string,"thumbnail_path"?: string | null,"thumbnail_url"?: string | null,"title"?: string,"transcript"?: string | null,"updated_at"?: string,"view_era"?: never,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "videos_channel_id_fkey"
      columns: ["channel_id"]
isOneToOne: false
      referencedRelation: "source_channels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "videos_platform_account_id_fkey"
      columns: ["platform_account_id"]
isOneToOne: false
      referencedRelation: "platform_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"visual_plans": {
                  Row: {
                    "brand_id": string,"checks": Json | null,"content_item_id": string,"created_at": string,"id": string,"script_id": string | null,"segments": NonNullable<Json>,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"checks"?: Json | null,"content_item_id": string,"created_at"?: string,"id"?: string,"script_id"?: string | null,"segments"?: NonNullable<Json>,"version": number
                  }
                  Update: {
                    "brand_id"?: string,"checks"?: Json | null,"content_item_id"?: string,"created_at"?: string,"id"?: string,"script_id"?: string | null,"segments"?: NonNullable<Json>,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "visual_plans_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visual_plans_content_item_id_fkey"
      columns: ["content_item_id"]
isOneToOne: false
      referencedRelation: "content_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visual_plans_script_id_fkey"
      columns: ["script_id"]
isOneToOne: false
      referencedRelation: "scripts"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "call_worker":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"can_read_channel":
{ Args: { "p_channel_id": string }; Returns: boolean
                           },
"can_read_video":
{ Args: { "p_video_id": string }; Returns: boolean
                           },
"claim_jobs":
{ Args: { "p_limit": number,"p_stale"?: string }; Returns: {
              "attempts": number,
"brand_id": string | null,
"created_at": string,
"dedupe_key": string | null,
"finished_at": string | null,
"id": string,
"last_error": string | null,
"locked_at": string | null,
"max_attempts": number,
"payload": NonNullable<Json>,
"result": Json | null,
"run_after": string,
"status": string,
"type": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"consume_api_quota":
{ Args: { "p_key": string,"p_limit": number,"p_tz"?: string,"p_units": number }; Returns: boolean
                           },
"create_brand":
{ Args: { "p_language"?: string,"p_name": string,"p_niche_description"?: string }; Returns: string
                           },
"enqueue_job":
{ Args: { "p_dedupe_key"?: string,"p_payload"?: Json,"p_type": string }; Returns: undefined
                           },
"is_app_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_brand_editor":
{ Args: { "p_brand_id": string }; Returns: boolean
                           },
"is_brand_member":
{ Args: { "p_brand_id": string }; Returns: boolean
                           },
"is_brand_owner":
{ Args: { "p_brand_id": string }; Returns: boolean
                           },
"match_niche_videos":
{ Args: { "p_brand_id": string,"p_embedding": string,"p_format"?: string,"p_kind"?: string,"p_limit"?: number,"p_min_score"?: number }; Returns: {
              "score": number,"similarity": number,"video_id": string
            }[]
                           },
"move_disconnected_account":
{ Args: { "p_account_id": string,"p_brand_id": string }; Returns: boolean
                           },
"search_library":
{ Args: { "p_brand_id": string,"p_embedding"?: string,"p_limit"?: number,"p_platform"?: string,"p_query": string,"p_types"?: (string)[],"p_winners_only"?: boolean }; Returns: {
              "chunk_id": string,"chunk_text": string,"is_winner": boolean,"item_platform": string,"item_title": string,"item_type": string,"library_item_id": string,"score": number,"similarity": number,"text_rank": number
            }[]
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
