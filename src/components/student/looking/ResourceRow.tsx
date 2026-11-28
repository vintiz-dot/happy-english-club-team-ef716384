/**
 * One resource as a row (Project Aurelia STU-LOOKING): a type icon and the type in words, the title in full (never cut),
 * the description, the classes it is for, and the existing open / download actions. Links open only through
 * openHttpUrl (safeHttpUrl); a file opens through the same signed-link call the old card used.
 * Replaces the emoji tile card for the student page; the teacher's own ResourceCard is not touched.
 */
import { useState } from "react";
import { Download, ExternalLink, File as FileIcon, FileText, Image as ImageIcon, Link2, Loader2, Music, Video } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia/shared";
import { StatusBadge } from "@/components/aurelia";
import { getFileTypeInfo, BLOOMS_LEVELS, PYP_THEMES } from "@/lib/resourceConstants";
import { getResourceSignedUrl, type Resource } from "@/hooks/useResources";
import { openHttpUrl, safeHttpUrl } from "@/lib/safeUrl";
import { useCopy } from "@/lib/copy/useCopy";

function iconFor(r: Resource) {
  const t = r.file_type ?? "";
  if (!r.storage_key && r.external_url) return Link2;
  if (t.startsWith("image/")) return ImageIcon;
  if (t.startsWith("video/")) return Video;
  if (t.startsWith("audio/")) return Music;
  if (t === "application/pdf") return FileText;
  return FileIcon;
}

const ACTION = cn(
  "inline-flex min-h-hec-target items-center justify-center gap-2 rounded-hec-md border px-4 text-hec-small font-medium transition-colors duration-hec-hover ease-hec disabled:cursor-not-allowed disabled:opacity-60",
  FOCUS,
);
// STU-PAGES-R2 (minor 13): every row's action is secondary, so a list of resources is not a column of navy
// primaries; the page keeps one quiet weight and the title leads.
const ACTION_SECONDARY = cn(ACTION, "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken");
const ACTION_PRIMARY = ACTION_SECONDARY;

export function ResourceRow({ resource, classNameMap }: { resource: Resource; classNameMap?: Map<string, string> }) {
  const { en } = useCopy();
  const [loading, setLoading] = useState(false);
  const Icon = iconFor(resource);
  const hasLink = !!safeHttpUrl(resource.external_url);
  const hasFile = !!resource.storage_key;
  const both = hasLink && hasFile;
  // The type, in words: "Link" for a link, else the file's own type (Image, Video, Audio, PDF, ...).
  const typeWord = !hasFile && hasLink ? en("lk.res.link") : getFileTypeInfo(resource.file_type).label;

  const openLink = () => { openHttpUrl(resource.external_url); };
  const openFile = async () => {
    if (!resource.storage_key) return;
    setLoading(true);
    try {
      const url = await getResourceSignedUrl(resource.storage_key);
      window.open(url, "_blank", "noopener");
    } catch {
      toast.error(en("lk.res.fileFailed"));
    } finally {
      setLoading(false);
    }
  };

  const tags: string[] = [];
  for (const v of resource.blooms_levels) {
    const b = BLOOMS_LEVELS.find((x) => x.value === v);
    if (b) tags.push(b.label);
  }
  for (const v of resource.pyp_themes) {
    const t = PYP_THEMES.find((x) => x.value === v);
    if (t) tags.push(t.shortLabel);
  }
  for (const tag of resource.vocab_tags) tags.push(tag);
  const classNames = (resource.class_ids ?? []).map((cid) => classNameMap?.get(cid) || "Class");

  return (
    <li className="flex min-w-0 flex-col gap-4 py-5 sm:flex-row sm:items-start sm:gap-6">
      <span aria-hidden="true" className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken text-hec-ink-soft sm:flex">
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="min-w-0 whitespace-normal break-words text-hec-h3 font-semibold text-hec-ink">{resource.title}</h3>
          <StatusBadge tone="neutral" icon={Icon}>{typeWord}</StatusBadge>
        </div>
        {resource.description ? <p className="max-w-prose whitespace-normal break-words text-hec-small text-hec-ink-soft">{resource.description}</p> : null}
        {classNames.length > 0 || tags.length > 0 ? (
          <p className="whitespace-normal break-words text-hec-caption text-hec-ink-soft">
            {[...classNames, ...tags].join(" · ")}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:w-auto sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        {hasLink ? (
          <button type="button" className={both ? ACTION_SECONDARY : ACTION_PRIMARY} onClick={openLink}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {both ? en("lk.res.link") : en("lk.res.open")}
            <span className="sr-only">: {resource.title}</span>
          </button>
        ) : null}
        {hasFile ? (
          <button type="button" className={ACTION_PRIMARY} onClick={openFile} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            {both ? en("lk.res.file") : en("lk.res.download")}
            <span className="sr-only">: {resource.title}</span>
          </button>
        ) : null}
      </div>
    </li>
  );
}
