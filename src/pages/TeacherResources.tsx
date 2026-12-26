import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { contextNote, effectiveClassId, readPageContext, withClass } from "@/lib/teacherPageContext";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  ExternalLink,
  Download,
  Loader2,
  FileText,
  Presentation,
  Table2,
  Film,
  Music,
  Image as ImageIcon,
  Link2,
  File as FileIcon,
  type LucideIcon,
} from "lucide-react";
import {
  useTeacherResources,
  useResourceSearch,
  usePagination,
  useDeleteResource,
  useClasses,
  getResourceSignedUrl,
  type Resource,
} from "@/hooks/useResources";
import { useTaMaterialAccess } from "@/hooks/useTaMaterialAccess";
import { ResourceUploadDialog } from "@/components/resources/ResourceUploadDialog";
import { BLOOMS_LEVELS, PYP_THEMES, getFileTypeInfo } from "@/lib/resourceConstants";
import { taExpiryLabel, taMayReadResource, taSignedUrlTtlSeconds } from "@/lib/taLessonWindow";
import { toast } from "sonner";
import { openHttpUrl } from "@/lib/safeUrl";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Page,
  PageHeader,
  SkeletonRows,
  StatusBadge,
  Surface,
  NAME,
} from "@/components/aurelia";
import { cn } from "@/lib/utils";

/** The kind of a resource in words, and its icon. A resource with only a link has no file type. */
function typeOf(resource: Resource): { word: string; Icon: LucideIcon } {
  const hasLink = !!resource.external_url;
  const hasFile = !!resource.storage_key;
  if (hasLink && !hasFile) return { word: "Link", Icon: Link2 };
  const label = getFileTypeInfo(resource.file_type).label;
  const Icon: LucideIcon =
    label === "PDF" || label === "DOC" || label === "DOCX" ? FileText
    : label === "PPT" || label === "PPTX" ? Presentation
    : label === "XLS" || label === "XLSX" ? Table2
    : label === "Video" ? Film
    : label === "Audio" ? Music
    : label === "Image" ? ImageIcon
    : FileIcon;
  return { word: hasLink ? `${label} and link` : label, Icon };
}

export default function TeacherResources() {
  const taAccess = useTaMaterialAccess();
  const isTaOnly = taAccess.isTaOnly;
  const {
    data: rawResources = [],
    isLoading: resourcesLoading,
    isError: resourcesError,
    refetch,
    isFetching,
  } = useTeacherResources({ enabled: !taAccess.checkingStaff });
  const classesQuery = useClasses();
  const allClasses = classesQuery.data ?? [];
  const deleteMutation = useDeleteResource();

  // For a TA, scope visible classes and resources strictly to active 48-hour lessons (enforced in SQL + live clock).
  const classes = useMemo(() => {
    if (!isTaOnly) return allClasses;
    const activeSet = new Set(taAccess.activeClassIds);
    return allClasses.filter((c) => activeSet.has(c.id));
  }, [isTaOnly, allClasses, taAccess.activeClassIds]);

  const { resources, taExpiryByResource } = useMemo(() => {
    if (!isTaOnly) {
      return { resources: rawResources, taExpiryByResource: new Map<string, number>() };
    }
    const allowed: Resource[] = [];
    const expiryMap = new Map<string, number>();
    for (const r of rawResources) {
      const check = taMayReadResource(r, taAccess.activeLessons, taAccess.nowUtcMs);
      if (check.allowed) {
        allowed.push(r);
        if (check.expiresAtUtcMs !== null) expiryMap.set(r.id, check.expiresAtUtcMs);
      }
    }
    return { resources: allowed, taExpiryByResource: expiryMap };
  }, [isTaOnly, rawResources, taAccess.activeLessons, taAccess.nowUtcMs]);

  // Filters (class lives in ?class= in the URL, below)
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [bloomFilter, setBloomFilter] = useState<string>("all");
  const [pypFilter, setPypFilter] = useState<string>("all");
  const [visFilter, setVisFilter] = useState<string>("all");

  const [searchParams, setSearchParams] = useSearchParams();
  const linkCtx = readPageContext(searchParams);
  const { lesson: linkLesson } = useLessonContext(linkCtx.sessionId);
  const linkClassId = effectiveClassId(linkCtx, linkLesson && linkLesson !== "failed" ? linkLesson.class_id : null);
  const linkNote = contextNote({ ctx: linkCtx, classes: classesQuery.isSuccess ? classes : null, lesson: linkLesson });
  const classFilter: string =
    linkClassId && (classesQuery.isPending || classes.some((c) => c.id === linkClassId)) ? linkClassId : "all";
  // A new class (from the address, Back or a link) starts the list on its first page.
  useEffect(() => {
    setPage(1);
  }, [classFilter]);
  const clearLink = () => {
    if (linkCtx.classId || linkCtx.sessionId) setSearchParams((prev) => withClass(prev, null), { replace: true });
  };
  const pickClass = (id: string) => {
    setPage(1);
    setSearchParams((prev) => withClass(prev, id === "all" ? null : id), { replace: true });
  };
  // The classes offered: those the teacher's resources are for, and the link's class (so its empty list can show).
  const classOptions = useMemo(() => {
    const used = new Set<string>();
    for (const r of resources) for (const id of r.class_ids || []) used.add(id);
    if (classFilter !== "all") used.add(classFilter);
    return classes.filter((c) => used.has(c.id));
  }, [resources, classes, classFilter]);

  // Dialogs
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editResource, setEditResource] = useState<Resource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Resource | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  // Class name lookup map
  const classNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allClasses) map.set(c.id, c.name);
    return map;
  }, [allClasses]);

  // Apply filters
  const filtered = useMemo(() => {
    let result = resources;
    if (bloomFilter !== "all") {
      result = result.filter((r) => r.blooms_levels.includes(bloomFilter));
    }
    if (pypFilter !== "all") {
      result = result.filter((r) => r.pyp_themes.includes(pypFilter));
    }
    if (!isTaOnly && visFilter !== "all") {
      result = result.filter((r) => r.visibility === visFilter);
    }
    if (classFilter !== "all") {
      result = result.filter((r) => (r.class_ids || []).includes(classFilter));
    }
    return result;
  }, [resources, bloomFilter, pypFilter, visFilter, classFilter, isTaOnly]);

  // Fuzzy search
  const searched = useResourceSearch(filtered, query);

  // Paginate
  const { paged, totalPages, currentPage, totalItems } = usePagination(searched, page);

  const handleDelete = async () => {
    if (!deleteTarget || isTaOnly) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget);
      toast.success("Resource deleted");
      setDeleteTarget(null);
    } catch {
      toast.error("Failed to delete resource");
    }
  };

  const handleDownload = async (resource: Resource) => {
    let ttlSeconds = 3600;
    if (isTaOnly) {
      const check = taMayReadResource(resource, taAccess.activeLessons, taAccess.nowUtcMs);
      if (!check.allowed) {
        toast.error("This lesson's resources have expired after 48 hours");
        return;
      }
      ttlSeconds = taSignedUrlTtlSeconds(check.expiresAtUtcMs, taAccess.nowUtcMs);
      if (ttlSeconds <= 0) {
        toast.error("This lesson's resources have expired after 48 hours");
        return;
      }
    }

    if (resource.external_url) {
      openHttpUrl(resource.external_url);
      return;
    }
    if (!resource.storage_key) return;
    setDownloading(resource.id);
    try {
      const url = await getResourceSignedUrl(resource.storage_key, ttlSeconds);
      window.open(url, "_blank", "noopener");
    } catch {
      toast.error("Could not download file");
    } finally {
      setDownloading(null);
    }
  };

  const anyFilter =
    bloomFilter !== "all" || pypFilter !== "all" || (!isTaOnly && visFilter !== "all") || classFilter !== "all" || query.trim() !== "";
  const resetFilters = () => {
    setQuery("");
    setBloomFilter("all");
    setPypFilter("all");
    setVisFilter("all");
    setPage(1);
    // The class is the address's: removing it shows every class.
    clearLink();
  };
  const openUpload = () => {
    if (isTaOnly) return;
    setEditResource(null);
    setUploadOpen(true);
  };

  const isLoading = taAccess.checkingStaff || resourcesLoading || (isTaOnly && taAccess.isLoading);
  const isError = resourcesError || (isTaOnly && taAccess.isError);

  let listBody;
  if (isLoading) {
    listBody = <SkeletonRows rows={5} figure={false} avatar label="Loading your resources" />;
  } else if (isError) {
    listBody = (
      <ErrorState
        title="Your resources could not be loaded"
        body="Nothing was changed. This is not the same as having no resources."
        onRetry={() => {
          void refetch();
          if (isTaOnly) void taAccess.refetch();
        }}
        retrying={isFetching || taAccess.isFetching}
      />
    );
  } else if (resources.length === 0) {
    listBody = isTaOnly ? (
      taAccess.activeLessons.length === 0 ? (
        <EmptyState
          kind="none"
          title="No active lesson resources right now"
          body="Lesson resources open on the morning of your lesson today and remain available for 48 hours after class ends, then are wiped automatically."
        />
      ) : (
        <EmptyState
          kind="none"
          title="No resources added for today's lesson"
          body="Files or links your teacher adds for today's lesson appear here and stay available for 48 hours after class ends."
        />
      )
    ) : (
      <EmptyState
        kind="none"
        title="No resources yet"
        body="Add a file, a folder or a link and choose the classes it is for."
        action={<Button className="min-h-hec-target" onClick={openUpload}><Plus className="h-4 w-4" aria-hidden="true" /> Add a resource</Button>}
      />
    );
  } else if (paged.length === 0) {
    const onlyClass = classFilter !== "all" && bloomFilter === "all" && pypFilter === "all" && visFilter === "all" && query.trim() === "";
    const filteredClassName = classes.find((c) => c.id === classFilter)?.name;
    listBody = (
      <EmptyState
        kind="filtered"
        title={onlyClass && filteredClassName ? `No resource is for ${filteredClassName} yet` : "No resource matches"}
        body={
          onlyClass
            ? isTaOnly
              ? "No resources have been added for this lesson yet."
              : "Resources appear here once you choose this class for them (Add a resource, step 3)."
            : "Try a different search or clear the filters."
        }
        action={<Button variant="outline" className="min-h-hec-target" onClick={resetFilters}>{onlyClass ? "Show every class" : "Clear the filters"}</Button>}
      />
    );
  } else {
    listBody = (
      <ul className="space-y-3">
        {paged.map((resource) => {
          const { word: typeWord, Icon: TypeIcon } = typeOf(resource);
          const bloomLabels = resource.blooms_levels
            .map((v) => BLOOMS_LEVELS.find((b) => b.value === v))
            .filter(Boolean);
          const pypLabels = resource.pyp_themes
            .map((v) => PYP_THEMES.find((t) => t.value === v))
            .filter(Boolean);
          const classNames = (resource.class_ids || []).map((cid) => classNameMap.get(cid) || "A class");
          const tags = [
            ...bloomLabels.map((b) => b!.label),
            ...pypLabels.map((t) => t!.shortLabel || t!.label),
            ...resource.vocab_tags,
          ];
          const isOpenLink = !!resource.external_url;
          const taExpiryMs = isTaOnly ? taExpiryByResource.get(resource.id) : undefined;

          return (
            <li key={resource.id}>
              <Surface padding="md" className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken text-hec-ink-soft sm:flex">
                  <TypeIcon className="h-5 w-5" aria-hidden="true" />
                </span>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                    <h3 className={cn(NAME, "min-w-0 flex-1 basis-48 text-hec-body font-semibold text-hec-ink [overflow-wrap:anywhere]")}>{resource.title}</h3>
                    {isTaOnly && taExpiryMs !== undefined ? (
                      <StatusBadge tone="neutral" icon={Clock} nowrap={false}>
                        {taExpiryLabel(taExpiryMs, taAccess.nowUtcMs)}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral" icon={resource.visibility === "private" ? EyeOff : Eye}>
                        {resource.visibility === "private" ? "Private" : "Shared"}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-1 text-hec-small text-hec-ink-soft tabular-nums">
                    <TypeIcon className="h-4 w-4 shrink-0 sm:hidden" aria-hidden="true" />
                    {typeWord}
                    {resource.file_size ? ` · ${(resource.file_size / 1024 / 1024).toFixed(1)} MB` : ""}
                    {" · Added "}
                    {format(new Date(resource.created_at), "d MMM yyyy")}
                  </p>
                  {classNames.length > 0 ? (
                    <p className="break-words text-hec-small text-hec-ink-soft">
                      <span className="font-medium text-hec-ink">For: </span>
                      {classNames.join(", ")}
                    </p>
                  ) : null}
                  {tags.length > 0 ? (
                    <p className="break-words text-hec-small text-hec-ink-soft">
                      <span className="font-medium text-hec-ink">Tags: </span>
                      {tags.join(", ")}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1 sm:shrink-0 sm:flex-nowrap sm:justify-end">
                  <Button
                    variant="outline"
                    className="min-h-hec-target gap-2"
                    onClick={() => handleDownload(resource)}
                    disabled={downloading === resource.id}
                    aria-label={`${isOpenLink ? "Open" : "Download"} ${resource.title}`}
                  >
                    {downloading === resource.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : isOpenLink ? (
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Download className="h-4 w-4" aria-hidden="true" />
                    )}
                    {downloading === resource.id ? "Opening..." : isOpenLink ? "Open the link" : "Download"}
                  </Button>
                  {!isTaOnly ? (
                    <>
                      <Button
                        variant="ghost"
                        className="min-h-hec-target gap-2"
                        onClick={() => {
                          setEditResource(resource);
                          setUploadOpen(true);
                        }}
                        aria-label={`Edit ${resource.title}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
                      </Button>
                      <Button
                        variant="ghost"
                        className="min-h-hec-target gap-2 text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
                        onClick={() => setDeleteTarget(resource)}
                        aria-label={`Delete ${resource.title}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                      </Button>
                    </>
                  ) : null}
                </div>
              </Surface>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Layout title="Resources">
      <Page variant="workspace">
        <PageHeader
          eyebrow="Teaching materials"
          title="Resources"
          description={
            isTaOnly
              ? "Files and links for today's lesson — available on the day of class and wiped automatically 48 hours after the lesson ends."
              : "Files, folders and links for your classes. Share a resource with students, or keep it private."
          }
          actions={
            !taAccess.checkingStaff && !isTaOnly ? (
              <Button onClick={openUpload} className="min-h-hec-target w-full sm:w-auto">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add a resource
              </Button>
            ) : undefined
          }
        />

        <PageContextNote note={linkNote} what="the list" onClear={() => pickClass("all")} />

        {/* ---- Filters ---- */}
        {!isError && (!isTaOnly || resources.length > 0 || anyFilter) ? (
          <FilterBar
            query={query}
            onQueryChange={(v) => { setQuery(v); setPage(1); }}
            searchLabel="Search resources"
            placeholder="Search title, tag or file"
            resultCount={isLoading ? undefined : totalItems}
            formatResultCount={(n) => (n === 1 ? "1 resource" : `${n} resources`)}
            onReset={anyFilter ? resetFilters : undefined}
          >
            <div className={cn("grid gap-3 sm:grid-cols-2", isTaOnly ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
              <div className="space-y-1">
                <Label htmlFor="resources-filter-class" className="text-hec-caption text-hec-ink-soft">For class</Label>
                <Select value={classFilter} onValueChange={pickClass}>
                  <SelectTrigger id="resources-filter-class" className="w-full">
                    <SelectValue placeholder="For class" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Every class</SelectItem>
                    {classOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="resources-filter-bloom" className="text-hec-caption text-hec-ink-soft">Bloom's level</Label>
                <Select value={bloomFilter} onValueChange={(v) => { setBloomFilter(v); setPage(1); }}>
                  <SelectTrigger id="resources-filter-bloom" className="w-full">
                    <SelectValue placeholder="Bloom's level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Bloom's levels</SelectItem>
                    {BLOOMS_LEVELS.map((b) => (
                      <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="resources-filter-pyp" className="text-hec-caption text-hec-ink-soft">PYP theme</Label>
                <Select value={pypFilter} onValueChange={(v) => { setPypFilter(v); setPage(1); }}>
                  <SelectTrigger id="resources-filter-pyp" className="w-full">
                    <SelectValue placeholder="PYP theme" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All PYP themes</SelectItem>
                    {PYP_THEMES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.shortLabel || t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!isTaOnly ? (
                <div className="space-y-1">
                  <Label htmlFor="resources-filter-visibility" className="text-hec-caption text-hec-ink-soft">Who can see it</Label>
                  <Select value={visFilter} onValueChange={(v) => { setVisFilter(v); setPage(1); }}>
                    <SelectTrigger id="resources-filter-visibility" className="w-full">
                      <SelectValue placeholder="Who can see it" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Everything</SelectItem>
                      <SelectItem value="shared">Shared</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          </FilterBar>
        ) : null}

        {/* ---- Resource List ---- */}
        {listBody}

        {/* ---- Pagination ---- */}
        {totalPages > 1 && (
          <nav aria-label="Resource pages" className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="min-h-hec-target"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </Button>
            <span className="text-hec-small text-hec-ink-soft tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-hec-target"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </nav>
        )}
      </Page>

      {/* ---- Upload / Edit Dialog (teachers & admins only) ---- */}
      {!isTaOnly ? (
        <>
          <ResourceUploadDialog
            open={uploadOpen}
            onOpenChange={setUploadOpen}
            editResource={editResource}
            initialClassId={classFilter !== "all" ? classFilter : null}
            initialSessionId={linkCtx.sessionId}
          />

          <ConfirmDestructiveDialog
            open={!!deleteTarget}
            onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
            title={deleteTarget ? `Delete "${deleteTarget.title}"?` : "Delete this resource?"}
            description={
              deleteTarget
                ? `"${deleteTarget.title}" will be removed${deleteTarget.storage_key ? ", with its file," : ""} and students can no longer open it. This cannot be undone.`
                : "This cannot be undone."
            }
            keepLabel="Keep the resource"
            actionLabel="Delete the resource"
            busyLabel="Deleting..."
            onConfirm={handleDelete}
          />
        </>
      ) : null}
    </Layout>
  );
}
