import { useCallback, useEffect, useMemo, useState } from "react";
import { FOCUS } from "@/components/aurelia/shared";
import { listInputs, loadProfile, watchDevices, type InputDevice } from "@/lib/recorder/devices";
import {
  cleanMicLabel,
  loadChosenGameMic,
  pickClassMic,
  saveChosenGameMic,
} from "@/lib/speakGames/classMic";
import { cn } from "@/lib/utils";

const SELECT = cn(
  "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink",
  FOCUS,
);

const WHY_HINT: Record<string, string> = {
  chosen: "Selected for class games",
  "recorder-room": "Classroom Room microphone (from Class Recorder)",
  "room-hint": "Classroom speakerphone",
  "non-teacher": "Non-lapel microphone",
  "only-mic": "Only microphone plugged in",
  none: "No microphone found yet",
};

export function useClassMic(userId: string | null | undefined, active = true) {
  const [inputs, setInputs] = useState<InputDevice[]>([]);
  const [chosen, setChosen] = useState(() => loadChosenGameMic(userId));

  useEffect(() => {
    setChosen(loadChosenGameMic(userId));
  }, [userId]);

  const refresh = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      setInputs(await listInputs());
    } catch {
      /* ignore device enumeration failure */
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refresh();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) return;
    return watchDevices((list) => setInputs(list));
  }, [active, refresh]);

  const profile = useMemo(() => (userId ? loadProfile(userId) : null), [userId, inputs]);
  const picked = useMemo(() => pickClassMic(inputs, { profile, chosen }), [inputs, profile, chosen]);
  const hasLabels = inputs.some((d) => !!d.label);

  const selectValue = chosen ? picked.why === "chosen" && picked.device ? picked.device.deviceId : chosen.deviceId : "auto";

  const onSelectChange = useCallback(
    (value: string) => {
      if (value === "auto") {
        saveChosenGameMic(userId, null);
        setChosen(null);
        return;
      }
      const match = picked.real.find((d) => d.deviceId === value);
      if (!match) return;
      const saved = { deviceId: match.deviceId, groupId: match.groupId, label: match.label };
      saveChosenGameMic(userId, saved);
      setChosen(saved);
    },
    [userId, picked.real],
  );

  return {
    inputs,
    hasLabels,
    picked,
    targetDeviceId: chosen ? (picked.why === "chosen" ? picked.device?.deviceId ?? null : chosen.deviceId) : null,
    selectValue,
    onSelectChange,
    refresh,
  };
}

export function ClassMicPicker({
  mic,
  id = "class-game-mic",
}: {
  mic: ReturnType<typeof useClassMic>;
  id?: string;
}) {
  const { picked, hasLabels, selectValue, onSelectChange } = mic;
  const activeLabel = picked.device ? cleanMicLabel(picked.device.label) : null;
  return (
    <div className="max-w-xl space-y-1.5">
      <label className="block text-hec-small font-medium text-hec-ink" htmlFor={id}>
        Class microphone
      </label>
      <select
        id={id}
        className={SELECT}
        value={selectValue}
        onChange={(e) => onSelectChange(e.target.value)}
        data-class-mic-picker
      >
        <option value="auto">
          {hasLabels && activeLabel
            ? `Automatic (Room mic: ${activeLabel})`
            : "Automatic (Room microphone)"}
        </option>
        {hasLabels &&
          picked.real.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {cleanMicLabel(d.label)}
            </option>
          ))}
      </select>
      {hasLabels && activeLabel && (
        <p className="text-hec-small text-hec-ink-soft">
          Listening with <span className="font-medium text-hec-ink">{activeLabel}</span> ({WHY_HINT[picked.why] ?? picked.why}).
        </p>
      )}
      {hasLabels && picked.isTeacherClipOn && (
        <p role="status" className="text-hec-small font-medium text-hec-ink">
          Warning: this looks like the teacher clip-on mic, so students across the room may not be heard. Choose the classroom speakerphone (Anker PowerConf S500) if it is plugged in.
        </p>
      )}
    </div>
  );
}
