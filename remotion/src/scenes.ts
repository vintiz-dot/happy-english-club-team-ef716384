// Every reception TV screen, by the start of its English title (app.js `t[0]`).
// `pick` opens that scene with the made-up demo data (?demo=1&pick=...).
// `at` is a Hanoi time for scenes that only show around a lesson (?at=HH:MM, focus.js).
// `secs` is the scene's own share of the TV's "seconds a screen" setting (app.js `secs`,
// 1 when it has none): the preview holds each screen exactly as long as the TV does.
// The first previews cut every screen after 10 to 14 seconds, where the TV holds it 14 to 22
// (owner, 11 Dec 2026: "The video you showed me was running too fast").
export type TvScene = { id: string; pick: string; secs: number; at?: string };

// Admin > Reception > "Seconds a screen": 14 on the school's TV (reception_settings.scene_seconds).
export const SCENE_SECONDS = 14;
export const framesOf = (s: TvScene, fps: number) => Math.round(SCENE_SECONDS * s.secs * fps);

export const SCENES: TvScene[] = [
  { id: "Welcome", pick: "Welcome", secs: 1.2 },
  { id: "SayItWithPip", pick: "Say it with Pip", secs: 1 },
  { id: "WhyFamiliesChooseHEC", pick: "Why families choose HEC", secs: 1.5 },
  { id: "Leaderboard", pick: "Leaderboard", secs: 1.4 },
  { id: "TopSpeakers", pick: "Top speakers", secs: 1.2 },
  { id: "EveryStudent", pick: "Every Student", secs: 1.3 },
  { id: "ClassStars", pick: "Class Stars", secs: 1 },
  { id: "Champions", pick: "Champions of", secs: 1 },
  { id: "StudentAwards", pick: "Student Awards", secs: 1 },
  { id: "OurSuccess", pick: "Our Success", secs: 1.2 },
  { id: "OurProgrammes", pick: "Our Programmes", secs: 1.3 },
  { id: "TalkToUs", pick: "Talk to us", secs: 1.2 },
  { id: "LifeAtHEC", pick: "Life at HEC", secs: 1.5 }, // an album: three of its pictures, 7 seconds each
  { id: "NewsAndEvents", pick: "News & Events", secs: 1 },
  { id: "FamiliesSay", pick: "Families Say", secs: 1.3 },
  { id: "HappyEnglishClub", pick: "Happy English Club", secs: 0.8 },
  { id: "WelcomeClass", pick: "Welcome, ", secs: 1.3, at: "18:42" },
  { id: "GreatWorkClass", pick: "Great work, ", secs: 1.3, at: "18:42" },
  { id: "TodayWeLearned", pick: "Today we learned", secs: 1.5, at: "18:42" },
  { id: "StarSentences", pick: "Star sentences", secs: 1.6, at: "18:42" },
  { id: "OurClassToday", pick: "Our class today", secs: 1.2, at: "18:42" },
  { id: "StarsOfTheLesson", pick: "Stars of the lesson", secs: 1.3, at: "18:42" },
  { id: "ProudOfToday", pick: "Proud of today?", secs: 1.2, at: "18:42" },
  { id: "BringAFriend", pick: "Bring a friend", secs: 1.2, at: "18:42" },
];
