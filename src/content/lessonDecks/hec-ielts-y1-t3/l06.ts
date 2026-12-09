// Sun Class, Year 1 Term 3, Lesson 6 (programme lesson 31): Advertising and shopping.
// Part 3 on advertising and persuasion, using the impersonal passive (It is often said
// that ..., Products are marketed as ...) to talk about claims without owning them.
// Listening Part 3: two students and a tutor analysing adverts for a media project,
// with three 'choose TWO from five' pairs (listen for both, then check). Stress in
// passive sentences, and a 2v2 mini-debate on advertising to children with a student
// chair and two judges. All scripts and questions are HEC's own; no real brand is named.
import type { Deck } from "@/lib/lessonDecks/types";

const ADVERTS = ["a bubble tea shop", "a mobile game", "a sports shoe brand", "an instant noodle brand", "a phone network"];
const TECHNIQUES = ["famous people", "special offers that end soon", "humour", "facts and numbers", "music that is easy to remember"];
const SURVEY = ["make it shorter", "ask parents as well", "add a question about prices", "give it out on paper", "remove the names of brands"];

export const l06: Deck = {
  id: "hec-ielts-y1-t3-l6",
  curriculum: "hec-ielts-sl",
  level: 1,
  unit: 3,
  lesson: 6,
  title: "Advertising and shopping",
  minutes: 120,
  inquiryPhases: ["Engage", "Investigate", "Generalize", "Reflect"],
  book: [],
  slides: [
    {
      kind: "title",
      title: "Sun Class: Speaking, Listening, Debate",
      subtitle: "Lesson 31 · Advertising and shopping",
      bigQuestion: "Do adverts tell us what we want, or decide it for us?",
    },
    {
      kind: "objectives",
      items: [
        "Answer Part 3 questions on advertising and persuasion: causes, effects and who is responsible.",
        "Use the passive for impersonal statements: It is often said that ..., Products are marketed as ..., X is believed to ...",
        "Stress the meaning words in passive sentences and keep is, are, been and was weak.",
        "Listening Part 3: choose TWO from five. Listen for both answers, cross out the options the speakers reject, then check.",
        "Run a 2v2 mini-debate on advertising to children, with rotating roles: speakers, a chair and two judges.",
      ],
    },
    {
      kind: "fluency",
      title: "Warm-up talk: 'An advert that worked on me' (3 partners)",
      routine: "4-3-2",
      mode: "pairs",
      minutes: 12,
      goal: "The third telling is where you can add the 'why': the story itself is already easy.",
      chunks: [
        "I first saw the advert on ...",
        "What made me want it was ...",
        "When I actually got it, ...",
        "Looking back, I think the advert worked because ...",
      ],
      recycle: ["a waste of time", "a double-edged sword", "give up your time"],
      rounds: [
        { seconds: 130, say: "Round 1: Speaker A talks; B listens and asks one question at the end. Swap." },
        { seconds: 100, say: "Round 2: Same story, new partner. Swap." },
        { seconds: 65, say: "Round 3: Move again, and end with one sentence about WHY the advert worked. Swap." },
      ],
      steps: [
        "Topic: 'Something I (or someone in my family) bought because of an advert, and whether it was worth it'. No brand names needed: 'a snack', 'a game', 'a pair of shoes'.",
        "Two lines facing a partner (line A and line B). In every round A talks first, then B. The listener nods and asks nothing until the end.",
        "Teacher: after round 1, stop for one minute. Put two mistakes you heard on the board (no names) and fix them together; then go on.",
        "At the bell: new partner. Line B moves one step. The same talk, with less time.",
        "Whole class: list the reasons on the board (a famous face, a deadline, a song ...). We will hear them again in the listening.",
      ],
      teacherNote: "Steer away from naming and shaming brands; 'a shoe brand' is enough. Note the reasons students give for the listening's choose-TWO preview. Timing (9 Dec 2026): each partner talks for 2:10, 1:40, 1:05 so that both partners speak in every round inside 12 minutes; the old 4, 3, 2 minutes each needed 18 minutes of talk alone. The player times the rounds and shows the \"New partner!\" card. Before round 1, play the example talk once if the class needs it.",
      tiers: [
        {
          level: "Support",
          task: "Write three keywords (the thing, where you saw the advert, was it worth it) and look at them only in the first round.",
          frames: [
            "I saw an advert for ...",
            "I bought it because ...",
            "It was / wasn't worth it.",
          ],
        },
        {
          level: "Core",
          task: "No notes. Tell it in order (past simple), describe the advert in detail, and give the reason it worked with 'because' or 'so'.",
        },
        {
          level: "Stretch",
          task: "No notes. In the last round, say what the advert wanted you to believe and whether that was true.",
          frames: ["The advert made it look as if ...", "In reality, ..."],
        },
      ],
      rotate: "lines",
      model: {
        title: "Example talk",
        text: "I first saw the advert on a video app. It was for a snack, and a famous influencer was eating it and laughing with her friends. What made me want it was that it was a limited-time offer with a free sticker. When I actually got it, it was too sweet and the bag was half empty. Looking back, I think the advert worked because it targeted people my age and made the snack look like part of a fun life. It was a typical impulse buy, and I fell for it.",
      },
    },
    {
      kind: "activity",
      title: "Homework check: family logs and gap sentences",
      tag: "Review",
      mode: "whole",
      minutes: 5,
      steps: [
        "Two students from the record sheet talk for 60 seconds each about an episode in their log. The teacher plays one timestamp, stops it, and asks what was said just before.",
        "Two-minute spoken quiz on last week's family phrases: the teacher reads back-of-card sentences with a gap (Working parents often ___ grandparents to collect the children) and the class says the phrase (rely on, bring up, share the chores, the generation gap ...).",
        "One voice note is played; the class says which generaliser (tend to, on the whole) the speaker used.",
      ],
      tiers: [
        { level: "Support", task: "Read your timestamp and words from the log, then one sentence about the episode with 'tend to'." },
        { level: "Core", task: "Log face down. Say what came before your timestamp and give one family phrase from last week in a new sentence." },
        { level: "Stretch", task: "Log face down. Say where the speaker generalised too much, and give a fairer version with an exception." },
      ],
      teacherNote: "Two new names from the record sheet. If a student cannot talk about their own log, speak to them privately after class, not in front of the group.",
    },
    {
      kind: "vocab",
      title: "Words for advertising and persuasion",
      words: [
        { word: "target (a group)", meaning: "aim a product or message at particular people", example: "Most mobile game adverts target children between eight and fourteen." },
        { word: "a limited-time offer", meaning: "a lower price that only lasts a short time, to make you buy now", example: "The limited-time offer made {s4} buy the shoes before she had really decided." },
        { word: "endorse", meaning: "say in public that you like a product, usually for money", example: "A famous footballer endorses the drink, so teenagers think it is healthy." },
        { word: "influencer", meaning: "a person online whom many people follow and copy", example: "Some influencers are paid to show products without saying so." },
        { word: "impulse buy", meaning: "something you buy suddenly, without planning to", example: "That keyring was an impulse buy at the checkout; I never use it." },
        { word: "fall for (something)", meaning: "believe a trick or a claim that is not true", example: "My little brother falls for every advert that says 'free'." },
      ],
    },
    {
      kind: "grammar",
      title: "Impersonal passive: It is often said that ...",
      hook: "In Part 3 and in debate you often need to report a claim without saying who made it, or without agreeing with it yet: the impersonal passive does exactly that.",
      form: [
        { label: "It + passive + that", pattern: "It is often said / believed / argued / claimed + that + clause: It is often said that adverts make children greedy." },
        { label: "Subject + passive + to", pattern: "X is said / thought / believed + to + verb: Influencers are thought to earn more than many doctors." },
        { label: "Marketed as", pattern: "X is marketed / sold / advertised as + noun or adjective: The drink is marketed as healthy." },
        { label: "Ordinary passive", pattern: "be + past participle (+ by ...): Children are targeted by game companies. / Many adverts are shown during cartoons." },
      ],
      explanation: [
        "'It is often said that ...' introduces a common view. You can then agree, partly agree or disagree: 'It is often said that ..., but in my view ...'. This is a strong way to begin a Part 3 answer or a rebuttal.",
        "'X is said to + verb' puts the topic first: 'Bubble tea is said to be the most advertised drink at our school.' For the past, use 'to have + past participle': 'He is said to have earned millions.'",
        "Use the ordinary passive when WHO does it is less important than WHAT happens: 'Many adverts are designed to make you feel left out.' Add 'by' only when the doer matters.",
        "Keep the form simple: the main work is choosing 'is' or 'are' and the right past participle (said, thought, shown, made, sold, designed).",
      ],
      examples: [
        { text: "It is often argued that adverts for snacks should not be shown during children's programmes.", note: "It + passive + that" },
        { text: "These shoes are marketed as the choice of champions, but they're made in the same factory as cheaper ones.", note: "marketed as + an ordinary passive" },
        { text: "{s5} says that young people are believed to trust influencers more than television.", note: "subject + passive + to" },
        { text: "Free games are designed to make players spend money later.", note: "ordinary passive with a purpose" },
      ],
      pitfalls: [
        { wrong: "It is say that adverts are harmful.", right: "It is said that adverts are harmful.", why: "The passive needs the past participle: said, not say." },
        { wrong: "Children are target by game companies.", right: "Children are targeted by game companies.", why: "Don't drop the -ed ending: it carries the passive meaning." },
        { wrong: "The drink is marketed like healthy.", right: "The drink is marketed as healthy.", why: "The phrase is 'marketed as'." },
      ],
    },
    {
      kind: "activity",
      title: "Claim, then answer: passive openings",
      tag: "Grammar",
      mode: "pairs",
      minutes: 8,
      steps: [
        "The teacher reads a common claim. A reports it impersonally ('It is often said that ...'); B answers: agree, partly agree or disagree, with a reason.",
        "Then A describes how the product is sold, with 'is marketed as' or another passive ('is shown', 'is designed to').",
        "Four claims, swapping who starts. Collect the best openings on the board for the Part 3 round.",
        "Last round: use one opening from the board to start a rebuttal for today's debate.",
      ],
      prompts: ["Adverts make children want things they don't need.", "Influencers are more honest than television adverts.", "Sports drinks are good for students.", "Without adverts, many apps would not be free."],
      frames: ["It is often said that ...", "It is sometimes claimed that ..., but ...", "... is marketed as ..., whereas in fact ...", "... is designed to ..."],
      tiers: [
        { level: "Support", task: "Report each claim with 'It is often said that ...' and answer 'I agree' or 'I disagree' with one reason.", frames: ["It is often said that ...", "I agree / disagree because ..."] },
        { level: "Core", task: "All three steps for every claim, using at least three different passive verbs (said, claimed, marketed, designed, shown)." },
        { level: "Stretch", task: "Use 'X is said to ...' and 'X is said to have ...' once each, and finish each answer with who should be responsible.", frames: ["... is said to have ...", "The responsibility lies with ..."] },
      ],
      teacherNote: "Prompt with 'Said or say?' and 'Target or targeted?' rather than correcting. The same openings are useful again in the summaries.",
    },
    {
      kind: "activity",
      title: "Pronunciation: stress in passive sentences",
      tag: "Pronunciation",
      mode: "whole",
      minutes: 8,
      steps: [
        "In a passive sentence the helper words are weak: 'is' /ɪz/ or /z/, 'are' /ə/, 'been' /bɪn/, 'was' /wəz/. The meaning words are strong: the topic, the past participle and the key detail.",
        "Say: 'It's OFten SAID that ADverts are HARMful.' Not every word: four beats.",
        "Groups say each line, tapping only on the stressed syllables.",
        "Pairs: one says a passive sentence from the grammar practice, the other taps the beats and checks the helpers stayed weak.",
      ],
      prompts: ["It's OFten SAID that ...", "CHILDren are TARgeted by GAME COMpanies.", "The DRINK is MARketed as HEALTHy.", "These ADverts are deSIGNED to make you FEEL LEFT OUT.", "MILLions of PHONES were SOLD last YEAR.", "She's SAID to have EARNED a forTUNE."],
      tiers: [
        { level: "Support", task: "Say the first three lines with the group, making only the capital-letter syllables strong." },
        { level: "Core", task: "Say all six lines with a partner tapping, then two passive sentences of your own from the grammar practice." },
        { level: "Stretch", task: "Say a 20-second Part 3 answer with two passives, then show your partner where 'are' and 'was' became /ə/ and /wəz/." },
      ],
      teacherNote: "The common error is stressing 'is' and 'are' equally with the participle. Model it; return to it in the delayed feedback.",
    },
    {
      kind: "speaking",
      title: "IELTS Part 3: advertising and persuasion",
      mode: "groups",
      minutes: 20,
      steps: [
        "Trios: an examiner, a speaker and a scorer. The examiner reads a question; the speaker has 10 seconds to think, then about a minute. The scorer uses the HEC rubric card (one band per criterion) and writes ONE thing to keep and ONE to fix.",
        "Every answer reports a view impersonally ('It is often said that ...'), takes a position, gives a cause or effect and an example.",
        "Rotate after two questions so everyone is speaker, examiner and scorer.",
        "Round 2: new trios. Answer ONE of the same questions again, fixing your one thing. A new scorer scores you on a fresh card: did a band move?",
      ],
      frames: ["It is often said that ..., and I'd largely agree, because ...", "One reason why adverts work is that ...", "As a result, many young people ...", "On the other hand, it could be argued that ...", "For instance, a lot of adverts on video apps are designed to ..."],
      prompts: [
        "Why are adverts aimed at children so effective?",
        "Do you think there is too much advertising in cities today?",
        "Are adverts on social media more persuasive than adverts on television? Why?",
        "Who should be responsible for protecting children from advertising: parents, schools or the government?",
        "Can advertising ever be good for society?",
        "Why do people sometimes buy things they don't need?",
      ],
      ielts: { part: 3, prepSeconds: 10, speakSeconds: 60, peerScore: true },
      tiers: [
        { level: "Support", task: "Answer in four sentences: 'It is often said that ...', your view, one reason, one example.", frames: ["It is often said that ...", "I think ...", "This is because ...", "For example, ..."] },
        { level: "Core", task: "Speak for 45-60 seconds with a reported view, a position, one cause or effect, a general example and two passive verbs." },
        { level: "Stretch", task: "Compare two kinds of advertising (online and on TV, or for children and for adults) and say which does more harm and why, conceding one point to the other side.", frames: ["Whereas TV adverts ..., online adverts ...", "While it's true that ..., the bigger problem is ..."] },
      ],
      fluencyTip: "'It is often said that ...' gives you three seconds to think while you speak; use it when you need a start.",
      teacherNote: "Prompt during talk ('Who says so?', 'Cause or effect?'); delayed feedback after round 2 with three anonymous lines, one about passive stress.",
    },
    {
      kind: "listening",
      title: "Listening Part 3: a media project on adverts",
      section: 3,
      mode: "solo",
      minutes: 22,
      context: "You will hear two students, Khanh and Lan, talking to their tutor, Mr Dung, about a media studies project on adverts aimed at teenagers. You have 30 seconds to look at questions 1-6.",
      strategy: {
        name: "Choose TWO from five: listen for both, then check",
        steps: [
          "Before you listen, underline the key idea in each of the five options and say it in other words: 'special offers that end soon' = a deadline, 'only until Sunday'.",
          "Expect all five options to be mentioned. Put a tick when the speakers keep an option and a cross when they reject it ('we dropped ...', 'hardly any', 'that's aimed at adults').",
          "Do not stop at the first answer: the second may come much later, or after a rejected option.",
          "Check: for each pair you should have two ticks and three crosses. If you have three ticks, listen again for the reason one was dropped.",
        ],
      },
      script: [
        { speaker: "Mr Dung", text: "So, Khanh and Lan, you're looking at adverts aimed at teenagers. Which adverts have you chosen?" },
        { speaker: "Khanh", text: "We started with the bubble tea shop near school, but it only advertises on posters, and we wanted adverts that teenagers see online." },
        { speaker: "Lan", text: "So we kept the mobile game, the one with the dragon. Everyone in our class has seen it." },
        { speaker: "Mr Dung", text: "What about the phone network adverts? They're everywhere at the moment." },
        { speaker: "Khanh", text: "We looked at those, but they're really aimed at parents, not teenagers. The other one we chose is the sports shoe brand, the advert with the basketball players." },
        { speaker: "Lan", text: "I also found an old instant noodle advert that was funny, but it's from ten years ago, so it doesn't tell us much about now." },
        { speaker: "Mr Dung", text: "Fine. And what did you find when you analysed them?" },
        { speaker: "Lan", text: "I expected lots of humour, because adverts for young people are supposed to be funny. But actually, there was hardly any." },
        { speaker: "Khanh", text: "What we saw again and again were famous people. The shoe advert is basically three players and a singer. And the game uses a well-known streamer." },
        { speaker: "Lan", text: "And deadlines. Both adverts say 'only until Sunday' or 'this week only'. It's designed to make you buy before you think." },
        { speaker: "Mr Dung", text: "What about the music? That's often said to be the most powerful thing." },
        { speaker: "Khanh", text: "The game's music is catchy, I'll admit, but the shoe advert has almost none, so we can't say it's a pattern. And only one advert used any numbers or facts." },
        { speaker: "Mr Dung", text: "Now, your survey. Thirty questions is a lot for a fourteen-year-old." },
        { speaker: "Lan", text: "We know. We're cutting it to twelve. And we're adding a version for parents, because they're the ones who actually pay." },
        { speaker: "Mr Dung", text: "Good. You could also take out the brand names, so people judge the adverts and not the brands." },
        { speaker: "Khanh", text: "We thought about that, but without the names nobody would recognise the adverts. We already ask about prices, and it stays online: paper copies would take weeks to collect." },
        { speaker: "Mr Dung", text: "Fair enough. Keep the names, then. Send me the shorter version by Friday." },
      ],
      questions: {
        type: "Multiple choice (choose TWO)",
        instructions: "Questions 1-2: which TWO adverts will the students analyse? Questions 3-4: which TWO techniques did they find in most of the adverts? Questions 5-6: which TWO changes will they make to the survey? The two answers in each pair can be in either order.",
        items: [
          { q: "1. An advert the students will analyse (one of TWO)", options: ADVERTS, answer: "a mobile game" },
          { q: "2. An advert the students will analyse (the other one)", options: ADVERTS, answer: "a sports shoe brand" },
          { q: "3. A technique found in most of the adverts (one of TWO)", options: TECHNIQUES, answer: "famous people" },
          { q: "4. A technique found in most of the adverts (the other one)", options: TECHNIQUES, answer: "special offers that end soon" },
          { q: "5. A change to the survey (one of TWO)", options: SURVEY, answer: "make it shorter" },
          { q: "6. A change to the survey (the other one)", options: SURVEY, answer: "ask parents as well" },
        ],
      },
      decoding: [
        { phrase: "there was hardly any", sounds: "'thair-wəz-HARD-li-EN-ee': 'hardly' means almost none, so the option is OUT" },
        { phrase: "they're really aimed at parents", sounds: "'thair-REE-li-AIM-dət-PAIR-ənts': 'aimed at' links into one word" },
        { phrase: "It's designed to make you buy", sounds: "'its-di-ZAIN-tə-MAY-kyə-BUY': a weak 'to', and 'make you' becomes 'may-kyə'" },
        { phrase: "I'll admit, but", sounds: "'ail-əd-MIT-bət': a concession; the important part comes after 'but'" },
      ],
      tiers: [
        { level: "Support", task: "First listening a little slower. Before it starts, write one other way of saying each option with the teacher, and tick or cross options as they come up." },
        { level: "Core", task: "One listening at normal speed. Check you have two ticks and three crosses per pair, compare with a partner, and listen again for any pair that doesn't add up." },
        { level: "Stretch", task: "One listening. Then, for every wrong option, quote the words that ruled it out and say which speaker did it." },
      ],
    },
    {
      kind: "debate",
      title: "2v2 mini-debate: adverts and children",
      mode: "groups",
      minutes: 30,
      stage: "3 2v2 mini-debate",
      motion: "This House believes that advertising to children should be banned.",
      speeches: [
        { role: "Proposition, opening speaker", seconds: 90, job: "Define 'children' (under 12? under 16?) and 'advertising' (online, TV, in shops), give the team's two points in a sentence each, then argue the first with an example." },
        { role: "Opposition, opening speaker", seconds: 90, job: "Accept or challenge the definition, give the team's two points in a sentence each, then argue the first with an example." },
        { role: "Proposition, second speaker", seconds: 90, job: "Rebuttal of the Opposition's strongest point ('It is often said that ..., but ...'), then the extension: your team's second point with a new example." },
        { role: "Opposition, second speaker", seconds: 90, job: "Rebuttal of the Proposition's strongest point, then the extension: your team's second point with a new example." },
        { role: "Opposition summary (opening speaker)", seconds: 60, job: "One minute: name the main clash and explain why your team won it. No new points." },
        { role: "Proposition summary (opening speaker)", seconds: 60, job: "One minute: name the main clash and explain why your team won it. No new points." },
        { role: "Chair and two judges", seconds: 90, job: "The chair runs the debate and keeps time; each judge gives the result with one reason from the judging card and one band on Fluency & Coherence for every speaker." },
      ],
      steps: [
        "Roles rotate from last week's list: four debaters (sides by lot), a chair and two judges. Last week's chair debates today; a debater becomes chair.",
        "Seven minutes of team prep from your keyword cards: agree two points, decide who argues which, and plan a rebuttal of the other side's strongest point.",
        "The chair opens the debate, calls the speakers, gives a 15-second warning and stops each speech on time. Only the chair may interrupt.",
        "Judges fill in the judging card as they listen: the best sentence from each team and the clash that matters most.",
        "Judges decide and explain in two sentences each. Then the whole class: would a ban work online, where adverts look like ordinary videos?",
      ],
      frames: ["Our team believes that ...", "By 'children', we mean ...", "It is often said that ..., but the evidence suggests ...", "Our opponents claimed that ...; that may be true for ..., but ...", "As my partner explained, ..., and what's more ...", "The main clash today was ..., and we won it because ...", "{s1} said that ..., but they did not explain who would pay for ..."],
      tiers: [
        { level: "Support", task: "Be an opening speaker or a judge. As a speaker, read your team's two points from your cards, then argue one with a reason and an example your partner helped you find.", frames: ["Our team believes that ...", "Our first point is ...", "For example, ...", "So ..."] },
        { level: "Core", task: "Be a second speaker: start your rebuttal with a passive opening, answer the strongest point, then extend with a new point that does not repeat your partner." },
        { level: "Stretch", task: "Be the chair or give a summary. As the summary, weigh the clash: whose harm is bigger, and for whom? No new points.", frames: ["Even if we accept that ..., the bigger issue is ...", "This matters more because ..."] },
      ],
      judging: ["Did each opening speaker define the motion and give both team points?", "Did the second speaker rebut the strongest point, then extend with something new?", "Did the summaries weigh the main clash without new points?", "Did the chair keep time and keep order fairly?", "Fluency & Coherence for each speaker: one band on the HEC rubric."],
    },
    {
      kind: "activity",
      title: "Reflection: what persuades me",
      tag: "Cool-down",
      mode: "solo",
      minutes: 6,
      steps: [
        "Write three sentences on your card.",
        "Read the first one to a partner, keeping 'is' and 'are' weak.",
      ],
      frames: ["It is often said that adverts ..., and I now think ...", "In the choose-TWO questions, I was nearly tricked by ...", "In the debate, the strongest argument was ..., because ..."],
      tiers: [
        { level: "Support", task: "Finish the three sentences. Bạn có thể viết câu cuối bằng tiếng Việt nếu cần." },
        { level: "Core", task: "Finish the three sentences, using one more passive verb (marketed, designed, targeted) in the first." },
        { level: "Stretch", task: "Answer today's big question with a concession: say how much adverts decide for us, for whom, and one way to resist them." },
      ],
    },
    {
      kind: "reflect",
      prompts: [
        "Do adverts tell us what we want, or decide it for us? Give one example from today.",
        "In the listening, how many options were mentioned in each pair, and what told you which two to keep?",
        "Which role did you have in the debate, and what will you do differently in that role next time?",
      ],
    },
    {
      kind: "vlog",
      title: "Video homework: a Part 3 on advertising",
      prompt: "Wednesday, one take with no cuts, in the app's video homework. Open with the date and this week's code word (said in class, written nowhere). Then three Part 3 answers, about a minute each, each one starting from a view reported with a passive: 1) 'Why are adverts aimed at children so effective?' 2) 'Are adverts on social media more persuasive than adverts on television?' 3) 'Should advertising to children be banned?' Close, in the same take, with the surprise question the teacher posts in the class Zalo group on Wednesday morning.",
      length: "3-4 minutes",
      tiers: [
        { level: "Support", who: "If long answers feel hard", frames: ["It is often said that ...", "I think ... because ...", "For example, ..."], tips: ["One keyword per question next to the camera.", "Four sentences for each answer is enough."] },
        { level: "Core", who: "Most students", frames: ["It is often argued that ..., and I'd partly agree.", "One reason why ... is that ...", "As a result, ..."], tips: ["Use two different passive verbs in each answer.", "Listen back: are 'is' and 'are' weak?"] },
        { level: "Stretch", who: "If you are already fluent", frames: ["... is said to ...", "While it's true that ..., the bigger problem is ...", "The responsibility lies with ..."], tips: ["In answer 3, concede one point and then outweigh it.", "No brand names: describe the product instead."] },
      ],
    },
    {
      kind: "homework",
      title: "This week, day by day (about 20 minutes a day)",
      // Anti-AI by design: everything that counts is in the student's own voice, made
      // on a given day and checked live. A chatbot can list persuasion techniques; it
      // cannot tell the teacher what the presenter said at 02:47 or answer a follow-up.
      items: [
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "8 minutes: one VOA Learning English story about shopping, money, business or the internet, slow level, transcript on the second listen. Log: date, title, ONE timestamp (for example 02:47) with the exact 5-8 words said there, and one sentence about the story starting 'It is said that ...'. Then a 20-second voice note, no script: would you buy it?", minutes: 40, tier: "Support", check: "Sunday: the teacher plays your story from your timestamp and asks what the speaker said next; voice notes are opened at random." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "12 minutes: a BBC Learning English '6 Minute English' episode about shopping, brands, money or the media, once without and once with the transcript. Log: date, title, TWO timestamps with the exact words, three phrases, and two options the presenters mentioned but did not choose. Then a 30-second voice note in one take: was the presenters' view fair?", minutes: 60, tier: "Core", check: "Sunday: two logs are chosen; the teacher plays one timestamp and asks which idea was rejected there and why. One voice note per student is played." },
        { label: "Daily listening + log", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "18 minutes: a TED-Ed video or a news podcast for young people about advertising, influencers or consumer habits, normal speed, no transcript first. Log: two timestamps with the exact words, the speaker's main claim, and one persuasion technique the speaker used on YOU. Then a 45-second voice note: did it work?", minutes: 90, tier: "Stretch", check: "Sunday: 60 seconds live on the technique you noticed, then a question from the class about the episode." },
        { label: "Shadowing", days: ["Mon", "Tue", "Thu", "Fri", "Sat"], detail: "5 minutes: choose 30 seconds of the day's listening with at least one passive in it. Mark the stressed syllables, then speak WITH the speaker 3 times, keeping 'is', 'are' and 'was' weak. Saturday: record your best try as audio and keep it.", minutes: 25, check: "Your Saturday audio is played next to the original; the teacher checks the beats and the weak helpers and writes one target on your card." },
        { label: "Recorded speaking (video homework)", days: ["Wed"], detail: "The three advertising answers on the previous slide, in the app: one take, no cuts, code word and date at the start, Wednesday's surprise question at the end.", minutes: 15, check: "The teacher scores it on the HEC rubric; a video without the code word or the surprise question does not count." },
        { label: "Vocabulary retrieval", days: ["Mon", "Tue", "Wed", "Thu", "Sat"], detail: "5 minutes: the 6 advertising words on cards (word on the front; on the back, a sentence about an advert or a shop you really know, with a gap), together with last week's family phrases and five cards from earlier this term. Say the word before you turn the card; any you miss go back in tomorrow's pile.", minutes: 25, check: "Next Sunday's Homework check, before the mini-mock: a 2-minute spoken quiz from your back-of-card sentences." },
        { label: "Debate prep", days: ["Wed", "Fri"], detail: "Next week's motion: 'This House would give every student a free bicycle.' Wednesday, 10 minutes: five keyword cards, 6 words a card at most: two points for each side with a real example (your journey to school, the traffic near the gate) and one rebuttal line. Friday, 10 minutes: speak 45 seconds a side from the cards with a timer. AI rule: you may ask an AI for ONE argument for the side you disagree with; note the question on the back of a card with one reason the answer is weak. Nothing else from an AI.", minutes: 20, check: "In the debate you speak from the cards only and answer a follow-up; if you used the AI argument, you explain to the class why it is weak." },
      ],
    },
    {
      kind: "vlog",
      title: "Fluency check: Choices and changes, mid-term",
      prompt: "Talk for two minutes, like a Part 2 long turn, about this term's Big Question: How do we decide what is better when good people disagree? Give one example from your own life, then say what you think and why.",
      length: "2 minutes",
      tiers: [
        {
          level: "Support",
          who: "If you need the frames",
          frames: [
            "I'd like to talk about ...",
            "For example, ...",
            "The main reason is that ...",
          ],
          tips: [
            "Look at the frames for 30 seconds, then look at the camera and talk.",
          ],
        },
        {
          level: "Core",
          who: "Most students",
          frames: [
            "One thing I've noticed is that ...",
            "A good example of this is when ...",
            "On balance, I think ... because ...",
          ],
          tips: [
            "Keep going for the full two minutes. If you stop, say 'Another thing is ...'",
          ],
        },
        {
          level: "Stretch",
          who: "If you can talk easily",
          frames: ["While it's true that ..., ...", "What really matters is ..."],
          tips: ["Use two chunks from this term, and a contrast."],
        },
      ],
      steps: [
        "Do not write a script: this check is about talking, not reading.",
        "One minute to think, as in Part 2. You may write five keywords.",
        "Press record and talk for two minutes. Keep going, even after a small mistake.",
      ],
      maxSeconds: 135,
      rubric: [
        { label: "Keeps going", description: "Talks for the full two minutes with few long stops.", weight: 3 },
        { label: "Linked ideas", description: "Joins ideas with because, so, whereas, for example.", weight: 2 },
        { label: "Term chunks", description: "Uses phrases from this term.", weight: 1 },
      ],
      kidSummary: "Talk for two whole minutes without long stops. Mistakes are OK: keep going!",
      words: [
        "target (a group)",
        "a limited-time offer",
        "endorse",
        "influencer",
        "impulse buy",
        "fall for (something)",
      ],
      fluencyCheck: true,
    },
  ],
};
