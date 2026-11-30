/**
 * Admin > Reception > The screen: background music for the reception TV.
 *
 * Owner, 30 Nov 2026: kids' music plays in reception whenever no lesson is
 * running and stops for lessons (public/reception-tv/music.js decides on the
 * TV). Here an admin switches it on or off, sets the volume, listens to and
 * removes songs, and adds new ones. The list and today's lesson times come
 * from reception-music, the same function the TV reads, with the display token.
 */
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Music, Pause, Play, Trash2, Upload } from "lucide-react";
import { Section } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { MAX_SONG_BYTES, MUSIC_BUCKET, MUSIC_FOLDER, songUpload, titleFromFile, trackFileName } from "@/lib/receptionMusic";

const db = supabase as any; // music_enabled / music_volume are newer than the generated types
const MIGRATION = "supabase/migrations/20261130220000_reception_music.sql";

type Track = { name: string; title: string; artist: string | null; licence: string | null; url: string; bytes: number | null };
type MusicInfo = { enabled: boolean; volume: number; installed: boolean; tracks: Track[]; lessons: { start: string; end: string }[]; today: string };

export default function ReceptionMusic({ token }: { token: string }) {
  const qc = useQueryClient();
  const key = ["reception", "music"];
  const info = useQuery({
    queryKey: key,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("reception-music", { body: { token } });
      if (error) throw error;
      if (!data || (data as any).error) throw new Error((data as any)?.error ?? "No answer from reception-music");
      return data as MusicInfo;
    },
  });

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [volume, setVolume] = useState<number | null>(null);
  const on = enabled ?? info.data?.enabled ?? true;
  const vol = volume ?? info.data?.volume ?? 35;

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await db.from("reception_settings")
        .update({ music_enabled: on, music_volume: vol, updated_at: new Date().toISOString() }).eq("id", true);
      if (error) {
        if (/music_(enabled|volume)/.test(error.message ?? "")) throw new Error(`Music settings need ${MIGRATION} pasted into the Supabase SQL editor first.`);
        throw error;
      }
    },
    onSuccess: () => { toast.success("Saved. The TV picks it up within 5 minutes."); setEnabled(null); setVolume(null); qc.invalidateQueries({ queryKey: key }); },
    onError: (e: any) => toast.error(e.message),
  });

  // Listening in the browser, one song at a time.
  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const toggle = (t: Track) => {
    if (!player.current) {
      player.current = new Audio();
      player.current.onended = () => setPlaying(null);
    }
    const a = player.current;
    if (playing === t.name) { a.pause(); setPlaying(null); return; }
    a.src = t.url;
    a.play().then(() => setPlaying(t.name), () => toast.error("This browser could not play it."));
  };

  const [deleting, setDeleting] = useState<Track | null>(null);
  const remove = useMutation({
    mutationFn: async (t: Track) => {
      const { data, error } = await supabase.storage.from(MUSIC_BUCKET).remove([`${MUSIC_FOLDER}/${t.name}`]);
      if (error) throw error;
      if (!data?.length) throw new Error(`Nothing was removed. Paste ${MIGRATION} into the Supabase SQL editor (it lets admins remove songs), then try again.`);
    },
    onSuccess: () => { toast.success("Removed. The TV stops playing it within 5 minutes."); setDeleting(null); if (playing) { player.current?.pause(); setPlaying(null); } qc.invalidateQueries({ queryKey: key }); },
    onError: (e: any) => { toast.error(e.message); setDeleting(null); },
  });

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [licence, setLicence] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const add = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a song file first.");
      const kind = songUpload(file);
      if (!kind) throw new Error("Use an MP3 or M4A file.");
      if (file.size > MAX_SONG_BYTES) throw new Error("That file is over 30 MB. Use a smaller MP3 or M4A.");
      const name = trackFileName(title || titleFromFile(file.name), artist || null, licence || null, kind.ext);
      const { error } = await supabase.storage.from(MUSIC_BUCKET).upload(`${MUSIC_FOLDER}/${name}`, file, { contentType: kind.contentType, upsert: false });
      if (error) {
        if (/mime|type/i.test(error.message) && kind.ext === "mp3") throw new Error(`MP3 files need ${MIGRATION} pasted into the Supabase SQL editor first (M4A works already).`);
        if (/exists|duplicate/i.test(error.message)) throw new Error("A song with that title is already on the list.");
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Added. The TV plays it within 5 minutes.");
      setFile(null); setTitle(""); setArtist(""); setLicence("");
      if (fileInput.current) fileInput.current.value = "";
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const lessons = info.data?.lessons ?? [];
  const tracks = info.data?.tracks ?? [];

  return (
    <Section
      title="Background music"
      description="Kids' music plays on the TV whenever no lesson is running: before the first lesson, between lessons and after the last. It stops for every lesson, for a video playing with sound, and when another app is on the TV."
    >
      {info.isLoading ? (
        <p className="text-hec-small text-hec-ink-soft"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" aria-hidden /> Loading the music list…</p>
      ) : info.error ? (
        <p className="text-hec-small text-hec-ink-soft">The music list could not be loaded ({(info.error as Error).message}). The reception-music function may not be deployed yet.</p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div className="space-y-6">
            {!info.data!.installed && (
              <p className="rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small text-hec-ink-soft">
                Music is on at 35 %. To switch it off, change the volume or add MP3 files, paste <span className="font-mono">{MIGRATION}</span> into the Supabase SQL editor.
              </p>
            )}
            <label className="flex min-h-hec-target items-center gap-3 text-hec-small text-hec-ink">
              <Switch checked={on} onCheckedChange={(v) => setEnabled(v)} disabled={!info.data!.installed} /> Play music when no lesson is running
            </label>
            <div className="space-y-2">
              <Label htmlFor="rc-music-volume">Volume: {vol} %</Label>
              <Slider id="rc-music-volume" min={0} max={100} step={5} value={[vol]} onValueChange={(v) => setVolume(v[0])} disabled={!info.data!.installed} />
              <p className="text-hec-small text-hec-ink-soft">Of the TV's own volume. Videos with sound stay at the TV's volume.</p>
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !info.data!.installed || (enabled === null && volume === null)}>
              {save.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} {save.isPending ? "Saving..." : "Save music settings"}
            </Button>
            <div className="space-y-1 border-t border-hec-line pt-6">
              <p className="text-sm font-medium text-hec-ink">Quiet today for lessons</p>
              <p className="text-hec-small text-hec-ink-soft">
                {lessons.length ? lessons.map((l) => `${l.start}–${l.end}`).join(", ") : "No lessons today: music plays whenever the TV is on."}
              </p>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <p className="mb-2 text-sm font-medium text-hec-ink">Songs ({tracks.length}, played in a shuffled order)</p>
              {tracks.length === 0 ? (
                <p className="text-hec-small text-hec-ink-soft">No songs yet. Add one below.</p>
              ) : (
                <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
                  {tracks.map((t) => (
                    <li key={t.name} className="flex items-center gap-3 px-3 py-2">
                      <Music className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-hec-ink">{t.title}</p>
                        <p className="truncate text-hec-small text-hec-ink-soft">{[t.artist, t.licence].filter(Boolean).join(" · ") || "No credit given"}</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => toggle(t)} aria-label={playing === t.name ? `Stop ${t.title}` : `Listen to ${t.title}`}>
                        {playing === t.name ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleting(t)} aria-label={`Remove ${t.title}`}>
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <fieldset className="space-y-3 border-t border-hec-line pt-6">
              <legend className="text-sm font-medium text-hec-ink">Add a song</legend>
              <Input ref={fileInput} type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(titleFromFile(f.name)); }} />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1"><Label htmlFor="rc-song-title">Title</Label><Input id="rc-song-title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="rc-song-artist">Artist</Label><Input id="rc-song-artist" value={artist} onChange={(e) => setArtist(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="rc-song-licence">Licence</Label><Input id="rc-song-licence" placeholder="e.g. CC BY 4.0" value={licence} onChange={(e) => setLicence(e.target.value)} /></div>
              </div>
              <p className="text-hec-small text-hec-ink-soft">
                Only add music the school may play in public: free-licence music (the TV shows the credit you type here), or songs
                covered by a public-performance licence. Popular commercial songs (Baby Shark, Cocomelon, Disney) need a licence from VCPMC.
              </p>
              <Button onClick={() => add.mutate()} disabled={!file || add.isPending}>
                {add.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Upload className="mr-1 h-4 w-4" aria-hidden />} {add.isPending ? "Adding..." : "Add the song"}
              </Button>
            </fieldset>
          </div>
        </div>
      )}
      <ConfirmDestructiveDialog
        open={deleting !== null}
        onOpenChange={(o) => { if (!o) setDeleting(null); }}
        title="Remove this song?"
        description={deleting ? `"${deleting.title}" is deleted from the music list and the TV stops playing it. This cannot be undone.` : ""}
        keepLabel="Keep it"
        actionLabel="Remove it"
        busyLabel="Removing..."
        onConfirm={() => { if (deleting) remove.mutate(deleting); }}
      />
    </Section>
  );
}
