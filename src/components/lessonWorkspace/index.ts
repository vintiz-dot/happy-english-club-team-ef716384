/**
 * The lesson workspace panels (Project Aurelia, LI-WORKSPACE): "The Intelligent Classroom".
 * Data: useLessonWorkspace(sessionId) and useLessonAudio({...}); decisions: src/lib/lessonWorkspace.ts.
 * Every panel renders only what the caller could read and says so when it could not.
 */
export { RecordingPanel, CompactPlayer, type RecordingPanelProps } from "./RecordingPanel";
export { TranscriptPlayer, type TranscriptPlayerProps } from "./TranscriptPlayer";
export { SpeakerStrip, type SpeakerStripProps } from "./SpeakerStrip";
export { ProcessingLifecycle, type ProcessingLifecycleProps } from "./ProcessingLifecycle";
export { MonitorFlags, TimeLink, type MonitorFlagsProps } from "./MonitorFlags";
export { TargetWordsPanel, type TargetWordsPanelProps } from "./TargetWordsPanel";
export { MicHealth, type MicHealthProps } from "./MicHealth";
export { RecordingCheck, type RecordingCheckProps } from "./RecordingCheck";
export { ChildSpeaking, ChildSpeakingForRole, NOT_A_MEASURE, type ChildSpeakingProps } from "./ChildSpeaking";
export { SpeakerChip, KindSwatch, MonitorNotice, KIND_ICON, KIND_FILL, ClassMark, SpeakerClassLegend, CLASS_ICON } from "./speakerKinds";
