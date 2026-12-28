"use client";

import { useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Input } from "@/components/ui/input";
import { requestUploadAction } from "@/lib/upload-actions";
import type { UploadKind } from "@/core/storage/uploads";

const MAX_BYTES = 50 * 1024 * 1024;

type State = { status: "idle" } | { status: "uploading" } | { status: "done"; path: string; name: string; type: string } | { status: "error"; message: string };

function storageClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * File input that uploads the chosen file straight to Supabase Storage through
 * a signed URL, then exposes only its path to the surrounding form (hidden
 * fields filePath, fileName, fileType). The form cannot be submitted while the
 * upload is running or after it failed.
 */
export function FileUploadInput({
  brandId,
  kind,
  accept,
  className,
}: {
  brandId: string;
  kind: UploadKind;
  accept?: string;
  className?: string;
}) {
  const [state, setState] = useState<State>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);

  function block(message: string) {
    inputRef.current?.setCustomValidity(message);
  }

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      block("");
      setState({ status: "idle" });
      return;
    }
    if (file.size > MAX_BYTES) {
      block("Fichier trop lourd (50 Mo maximum).");
      setState({ status: "error", message: "Fichier trop lourd (50 Mo maximum)." });
      return;
    }
    block("Envoi du fichier en cours…");
    setState({ status: "uploading" });
    try {
      const res = await requestUploadAction(brandId, kind, { name: file.name, size: file.size, type: file.type });
      if (!res.ok || !res.data) throw new Error(res.ok ? "Préparation de l'envoi impossible." : res.error);
      const { error } = await storageClient()
        .storage.from("library")
        .uploadToSignedUrl(res.data.path, res.data.token, file, { contentType: file.type || "application/octet-stream" });
      if (error) throw new Error(error.message);
      block("");
      setState({ status: "done", path: res.data.path, name: file.name, type: file.type });
    } catch (err) {
      const message = `Envoi échoué : ${err instanceof Error ? err.message : String(err)}`;
      block(message);
      setState({ status: "error", message });
    }
  }

  return (
    <div className="space-y-1">
      <Input ref={inputRef} type="file" accept={accept} className={className} onChange={onChange} />
      {state.status === "done" && (
        <>
          <input type="hidden" name="filePath" value={state.path} />
          <input type="hidden" name="fileName" value={state.name} />
          <input type="hidden" name="fileType" value={state.type} />
          <p className="text-xs text-success">Fichier envoyé.</p>
        </>
      )}
      {state.status === "uploading" && <p className="text-xs text-muted-foreground">Envoi du fichier…</p>}
      {state.status === "error" && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
    </div>
  );
}
