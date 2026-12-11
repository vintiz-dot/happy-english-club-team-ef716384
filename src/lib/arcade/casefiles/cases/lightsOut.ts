/**
 * Case 1: "The Night the Lights Went Out" at Hotel Midnight (written by Claude, 11 Dec 2026; not yet read against
 * any class's book). One night, told at three levels (the arcade's bands 1, 2 and 3), with two covers:
 *   theft   the Moon Diamond is taken from the library. Nobody is hurt. Every class may get it.
 *   murder  Lord Ashby is found dead in the library. Nothing is shown and nothing is described: no body, no
 *           weapon, no wound, no method. Only for the oldest classes (the owner's choice on 11 Dec 2026: "Real
 *           murder, oldest classes only"); the screen asks for it under the same rule as The Midnight Guest.
 *
 * What truly happened (the same in both covers):
 *   8:00 Lord Ashby locks the library. Mr Cobble, the manager, opens the hall clock "to repair it".
 *   8:10 the lights go out. Mr Cobble goes up the stairs in the dark.
 *   8:11 the library is opened with the master key, which only Mr Cobble has.
 *   8:15 the lights come back; Mr Cobble comes down the stairs.
 *   8:30 the crime is found.
 * Why: Lord Ashby is selling the hotel on Friday, and Mr Cobble has lived and worked there for thirty years.
 *
 * Everybody else has a reason to be suspected and a proof that it was not them. One of them lies about where she
 * was, and her lie is NOT the crime: she was eating the cook's cake. A case must teach that a lie and guilt are
 * two things (the owner's notes: "red herrings are distinguishable from decisive evidence").
 *
 * The youngest classes (band 0) get their own small case, cases/cake.ts.
 */
import type { Band } from "../../levels";
import type { CaseFile, CaseSuspect, Cover, Evidence, Statement } from "../types";

type B = 1 | 2 | 3;

export function lightsOut(band: Band, cover: Cover = "theft"): CaseFile {
  const b: B = band <= 1 ? 1 : band === 2 ? 2 : 3;
  // the younger of the three levels never gets the murder cover
  const murder = cover === "murder" && b >= 2;
  /** the same line at the three levels */
  const L = (one: string, two: string, three: string) => (b === 1 ? one : b === 2 ? two : three);
  /** the same line under the two covers */
  const V = (theft: string, dead: string) => (murder ? dead : theft);
  const full = b >= 2;

  const suspects: CaseSuspect[] = [
    {
      id: "whistle", name: "Mrs Whistle", role: "the gardener",
      about: L("She looks after the hotel garden.", "She has looked after the hotel garden for ten years.", "She has looked after the hotel's garden and its famous orchids for ten years."),
      link: L("Lord Ashby wants a car park on her garden. She is angry.", "Lord Ashby wants to build a car park on her garden. They argued this afternoon.", "Lord Ashby intends to build a car park where her garden is. They were heard arguing this afternoon."),
      face: { job: "gardener", bits: { hat: true, glasses: false, scarf: true, coat: true, item: true, cat: false, wet: true }, look: { skin: 1, hair: 5, hairStyle: 2, hatStyle: 1, face: 1, brow: 0, mouth: 1, nose: 1, back: 2 }, voice: { pitch: 1.2, rate: 0.95 } },
    },
    {
      id: "pond", name: "Mr Pond", role: "the pianist",
      about: L("He plays the piano in the ballroom.", "He plays the piano in the ballroom every evening.", "He has played the piano in the ballroom every evening since the summer."),
      link: L("Lord Ashby says his music is too loud. He pays him less now.", "Lord Ashby said his music was too loud and cut his pay.", "Lord Ashby complained that his music was too loud and cut his pay last month."),
      face: { job: "singer", bits: { hat: false, glasses: true, scarf: true, coat: false, item: false, cat: false, wet: false }, look: { skin: 3, hair: 0, hairStyle: 4, hatStyle: 0, face: 0, brow: 1, mouth: 0, nose: 0, back: 1 }, voice: { pitch: 0.85, rate: 1 } },
    },
    {
      id: "thimble", name: "Miss Thimble", role: "the explorer",
      about: L("She is a guest. She travels the world.", "She is a guest in Room 7. She travels the world and collects famous stones.", "A guest in Room 7, she travels the world collecting famous stones for a museum."),
      link: L("She wants to buy the Moon Diamond. Lord Ashby said no.", "She wanted to buy the Moon Diamond, but Lord Ashby refused.", "She offered to buy the hotel's Moon Diamond, and Lord Ashby refused her twice."),
      face: { job: "explorer", bits: { hat: true, glasses: false, scarf: false, coat: true, item: false, cat: false, wet: false }, look: { skin: 0, hair: 3, hairStyle: 4, hatStyle: 2, face: 2, brow: 2, mouth: 2, nose: 2, back: 3 }, voice: { pitch: 1.35, rate: 1.05 } },
    },
    ...(full ? [{
      id: "ripple", name: "Dr Ripple", role: "the doctor",
      about: L("", "He is the hotel's doctor. He has dinner here every Friday.", "The hotel's doctor, who has dined here every Friday for years."),
      link: L("", "Lord Ashby has not paid the doctor's bill for a year.", "Lord Ashby has owed him a year's fees and has ignored every letter."),
      face: { job: "doctor" as const, bits: { hat: false, glasses: true, scarf: false, coat: false, item: true, cat: false, wet: false }, look: { skin: 2, hair: 6, hairStyle: 0, hatStyle: 0, face: 1, brow: 0, mouth: 3, nose: 1, back: 4 }, voice: { pitch: 0.75, rate: 0.92 } },
    }] : []),
    {
      id: "cobble", name: "Mr Cobble", role: "the manager",
      about: L("He is the manager. He also repairs the clocks.", "He is the manager, and he repairs the hotel's clocks himself.", "The manager, who also repairs the hotel's old clocks himself."),
      link: L("He has worked here for thirty years. He keeps the keys.", "He has worked at Hotel Midnight for thirty years. He looks after all the keys.", "He has worked at Hotel Midnight for thirty years and is responsible for every key in the building."),
      face: { job: "clockmaker", bits: { hat: false, glasses: true, scarf: false, coat: true, item: true, cat: false, wet: false }, look: { skin: 5, hair: 5, hairStyle: 0, hatStyle: 3, face: 0, brow: 1, mouth: 1, nose: 2, back: 0 }, voice: { pitch: 0.95, rate: 0.9 } },
    },
  ];

  const statements: Statement[] = [
    // ---- Mrs Whistle
    { id: "whistle-says", by: "whistle", ask: "", focus: "past continuous",
      text: L("I was in the greenhouse. I was watering my flowers.", "I was in the greenhouse all evening. I was watering my orchids by lantern light.", "I was in the greenhouse all evening, watering my orchids by lantern light. I never came into the house.") },
    { id: "whistle-argue", by: "whistle", ask: L("Are you angry with Lord Ashby?", "Did you argue with Lord Ashby?", "What was your argument with Lord Ashby about?"), focus: "past simple",
      text: L("Yes, I am angry. But I went back to my flowers.", "Yes, we argued at four o'clock. I was angry, but I went back to my plants.", "We argued at four about his car park. I was furious, I admit, but I went straight back to my plants.") },
    { id: "whistle-flash", by: "whistle", ask: L("What did you see in the dark?", "Did you see anything when the lights went out?", "Did you notice anything when the lights went out?"), focus: L("past simple", "past continuous", "past continuous"),
      text: L("I saw a flash from a window. It was a camera!", "I saw a flash from an upstairs window. Somebody was taking a photo of the garden.", "There was a flash from an upstairs window. Somebody was taking a photograph of the garden in the storm.") },
    // ---- Mr Pond
    { id: "pond-says", by: "pond", ask: "", focus: L("past continuous", "past continuous", "past continuous + never"),
      text: L("I was playing the piano. I did not stop.", "I was playing the piano in the ballroom from eight until nine. I never stopped.", "I was playing in the ballroom from eight until nine, and I never stopped once.") },
    { id: "pond-dark", by: "pond", ask: L("What did you do in the dark?", "What did you do when the lights went out?", "What did you do when the lights went out?"), focus: L("present simple", "so + reason", "so + reason"),
      text: L("I played and played. I know the song well.", "I kept playing. I know the song by heart, so I don't need any light.", "I simply kept playing. I know the piece by heart, so I had no need of light.") },
    { id: "pond-keys", by: "pond", ask: L("What did you hear?", "Did you hear anything strange?", "Did you hear anything unusual?"), focus: L("past simple", "past simple", "reported sound"),
      text: L("I heard keys on the stairs. Lots of keys!", "At about ten past eight I heard keys on the stairs: a big bunch of keys.", "At about ten past eight I heard a large bunch of keys jingling on the stairs.") },
    // ---- Miss Thimble (her public statement is a lie, and not the crime)
    { id: "thimble-says", by: "thimble", ask: "", focus: L("past simple negative", "past continuous", "past continuous"),
      text: L("I was in my room. I did not go out.", "I was in my room all evening, writing letters. I didn't go out at all.", "I was in my room all evening, writing letters. I didn't set foot outside it.") },
    { id: "thimble-diamond", by: "thimble", ask: L("Why do you want the diamond?", "Why did you want the Moon Diamond?", "Why were you so keen to have the Moon Diamond?"), focus: L("present simple", "present simple", "present perfect"),
      text: L("It is for a museum. I always pay for my stones.", "It is for a museum. I collect famous stones, but I always pay for them.", "It was for the museum. I have collected famous stones all my life, and I have always paid for them.") },
    // ---- Dr Ripple
    ...(full ? [
      { id: "ripple-says", by: "ripple", ask: "", focus: "past continuous + until",
        text: L("", "I was having dinner in the dining room. I stayed at my table until half past eight.", "I was dining alone in the dining room, and I remained at my table until half past eight.") },
      { id: "ripple-money", by: "ripple", ask: L("", "Were you angry about the money?", "Were you angry about the money he owed you?"), focus: "past simple",
        text: L("", "A little. But I am a doctor. I wrote him a letter, and that is all.", "Somewhat. But I am a doctor, not a thief in the night. I wrote him a letter, and that is all.") },
    ] as Statement[] : []),
    // ---- Mr Cobble
    { id: "cobble-says", by: "cobble", ask: "", focus: L("past continuous", "past continuous + never", "past continuous + never"),
      text: L("I was in the hall. I was fixing the big clock. I did not leave the hall.", "I was in the hall from eight o'clock until half past eight. I was repairing the big clock. I never left the hall.", "I was in the hall from eight until half past, repairing the big clock. I never left the hall, not for a moment.") },
    { id: "cobble-saw", by: "cobble", ask: L("Who did you see?", "Did you see anyone near the library?", "Did you see anyone near the library that evening?"), focus: L("past simple", "past continuous", "past continuous"),
      text: L("I saw Mrs Whistle at ten past eight. She was at the library door!", "Yes! At ten past eight, just before the lights went out, I saw Mrs Whistle. She was standing at the library door.", "As a matter of fact, yes. At ten past eight, just before the lights failed, I saw Mrs Whistle standing at the library door.") },
    { id: "cobble-key", by: "cobble", ask: L("Who has a key to the library?", "Who has a key to the library?", "Who is able to open the library?"), focus: L("have", "present perfect + never", "present perfect + never"),
      text: L("Lord Ashby has a key. I have the master key. It is in my pocket.", "Lord Ashby has one. I have the master key, of course, but it has never left my pocket.", "Lord Ashby has his own key. I hold the master key, naturally, but it has never left my pocket.") },
  ];

  const evidence: Evidence[] = [
    // ---- lying at the scene
    { id: "notes", kind: "log", title: "The Inspector's notes", batch: 0, from: "Inspector Wick",
      rows: [
        ["8:00", L("Lord Ashby locked the library.", "Lord Ashby locked the library door.", "Lord Ashby locked the library door himself.")],
        ["8:10", L("The lights went out.", "All the lights in the hotel went out.", "Every light in the hotel went out.")],
        ["8:15", L("The lights came back.", "The lights came back on.", "The lights came back on.")],
        ["8:30", V(L("The diamond was gone!", "The safe was open, and the Moon Diamond was gone.", "The safe was found open, and the Moon Diamond had gone."), L("", "Lord Ashby was found dead in the library.", "Lord Ashby was found dead in the library."))],
      ],
      gist: L("It happened in the dark, from 8:10 to 8:15.", `It happened between 8:00 and 8:30, most likely while the lights were out.`, "Whatever happened, it happened between 8:00 and 8:30, most probably during the five minutes of darkness."), focus: "past simple, times" },
    { id: "door", kind: "photo", title: "The library door", batch: 0, art: "door",
      caption: L("The door is not broken. Somebody had a key.", "The library door was not broken. Somebody opened it with a key.", "The library door had not been forced. Whoever went in must have used a key."),
      gist: L("The person had a key.", "Whoever did it had a key to the library.", "Whoever did it must have had a key to the library."), focus: L("past simple", "passive", "must have + past participle") },
    { id: "oil", kind: "photo", title: "The library carpet", batch: 0, art: "carpet",
      caption: L("There is black oil on the carpet.", "A drop of black oil on the library carpet. It is still wet.", "A drop of black oil on the library carpet, still wet when it was found."),
      gist: L("Who uses black oil?", "Somebody with black oil on their hands or shoes was in the library tonight.", "Someone with black oil on their hands or shoes had been in the library that evening."), focus: L("there is", "there is / was", "past perfect") },
    // ---- a lead each
    { id: "photo", kind: "photo", title: "A guest's photo of the storm", batch: 1, art: "greenhouse", from: "Room 12",
      caption: L("8:10. A woman in a big hat is in the greenhouse. She has a lantern.", "Taken at 8:10 from an upstairs window. A lantern is burning in the greenhouse, and a woman in a big hat is watering plants.", "Taken at 8:10 from an upstairs window: a lantern is burning in the greenhouse, where a woman in a wide hat is watering plants."),
      gist: L("Mrs Whistle was in the greenhouse at 8:10.", "At 8:10 Mrs Whistle was in the greenhouse, on the other side of the garden.", "At 8:10 Mrs Whistle was in the greenhouse, on the far side of the garden from the house."), focus: L("present continuous", "present continuous", "relative clause (where)") },
    { id: "cook", kind: "witness", title: "The cook's story", batch: 1, from: "Mrs Crumb, the cook",
      lines: [
        L("The piano did not stop. Not in the dark!", "The piano never stopped, not even in the dark.", "The piano never stopped, not even when the lights failed."),
        L("At ten past eight Miss Thimble was in my kitchen. She was eating my cake!", "At ten past eight Miss Thimble was in my kitchen, eating my chocolate cake!", "At ten past eight I caught Miss Thimble in my kitchen, helping herself to my chocolate cake!"),
        L("She stayed with me in the dark.", "Then the lights went out, and she stayed with me until they came back.", "Then the lights went out, and she stayed beside me until they came back on."),
      ],
      gist: L("Mr Pond was at the piano. Miss Thimble was in the kitchen.", "Mr Pond was at the piano the whole time, and Miss Thimble was in the kitchen during the power cut.", "Mr Pond was at the piano throughout, and Miss Thimble spent the power cut in the kitchen."), focus: L("past continuous", "past continuous + until", "past simple + until") },
    ...(full ? [{ id: "bill", kind: "bill" as const, title: "A dining room bill", batch: 1 as const, from: "Table 4: Dr Ripple",
      rows: [["7:50", "soup"], ["8:05", "fish"], ["8:12", L("", "one candle (power cut)", "one candle (power cut)")], ["8:20", "ice cream"]] as [string, string][],
      lines: [L("", "Waiter's note: the doctor did not leave his table.", "Waiter's note: the gentleman did not leave his table at any time.")],
      gist: L("", "Dr Ripple was at his table from 7:50 to 8:20. The waiter was with him in the dark.", "Dr Ripple was at his table from 7:50 until at least 8:20, and the waiter attended him during the power cut."), focus: "times, past simple negative" }] : []),
    { id: "letter", kind: "letter", title: "A letter in the manager's desk", batch: 1, from: "Lord Ashby", to: "Mr Cobble",
      lines: [
        L("I am selling Hotel Midnight.", "I am selling Hotel Midnight and the Moon Diamond.", "I have decided to sell Hotel Midnight, together with the Moon Diamond."),
        L("It closes on Friday.", "The hotel closes on Friday.", "The hotel will close its doors on Friday."),
        L("I am sorry. You must find a new job.", "After thirty years, I am sorry: you must find a new job and a new home.", "After thirty years of service, I am sorry to say that you must find a new post and a new home."),
      ],
      gist: L("Mr Cobble will lose his job on Friday.", "Mr Cobble was going to lose his job and his home on Friday.", "Mr Cobble was about to lose both his post and his home."), focus: L("present continuous (future)", "going to", "be about to") },
    { id: "threat", kind: "letter", title: "A note on Lord Ashby's desk", batch: 1, from: "O. Whistle", to: "Lord Ashby",
      lines: [L("Do not touch my garden! You will be sorry!", "If you touch my garden, you will be sorry!", "If you so much as touch my garden, you will be sorry!")],
      gist: L("Mrs Whistle was very angry.", "Mrs Whistle was very angry. But being angry is not proof.", "Mrs Whistle was furious. Anger, however, is a motive and not a proof."), focus: L("imperative", "first conditional", "first conditional") },
    { id: "keys", kind: "note", title: "The key cupboard", batch: 1, from: "Hotel Midnight: keys",
      lines: [
        L("Library key: Lord Ashby.", "Library key: one. Kept by Lord Ashby.", "Library key: one only, kept by Lord Ashby."),
        L("Master key: Mr Cobble. It opens all the doors.", "Master key: one. Kept by the manager, Mr Cobble. It opens every door.", "Master key: one only, kept by the manager, Mr Cobble. It opens every door in the hotel."),
      ],
      gist: L("Only Mr Cobble has the master key.", "Only two keys open the library: Lord Ashby's, and Mr Cobble's master key.", "Only two keys can open the library: Lord Ashby's own, and the master key held by Mr Cobble."), focus: L("has", "passive (kept by)", "passive (kept by, held by)") },
    { id: "card", kind: "note", title: "The repair card on the hall clock", batch: 1, from: "Clock repairs",
      rows: [["Started", "8:00"], ["Clock stopped", "8:05"], ["Finished", "—"], ["Tools", L("cloth, black oil", "screwdriver, cloth, black clock oil", "screwdriver, cloth, black clock oil")]],
      gist: L("The clock is not fixed. Mr Cobble uses black oil.", "The repair was never finished, and the clockmaker uses black oil.", "The repair was never completed, and the clockmaker works with black oil."), focus: L("present simple", "passive", "passive") },
    ...(full ? [{ id: "map", kind: "map" as const, title: "A plan of the hotel", batch: 1 as const, art: "hotel",
      caption: L("", "The hall is downstairs. The library is upstairs, at the end of the corridor. From the hall you cannot see the library door.", "The hall is on the ground floor; the library is upstairs at the far end of the corridor. The library door cannot be seen from the hall."),
      gist: L("", "Nobody standing in the hall can see the library door.", "Nobody standing in the hall could possibly see the library door."), focus: L("", "cannot + verb", "passive, could possibly") }] : []),
    // ---- arriving half way
    { id: "keylog", kind: "log", title: "The lock company's record", batch: 2, from: "Every door, tonight",
      rows: [
        ["7:55", L("Room 7: guest OUT", "Room 7 (Miss Thimble): door locked, guest OUT", "Room 7 (Miss Thimble): door locked from outside, guest OUT")],
        ["8:00", L("Library: LOCKED (Lord Ashby's key)", "Library: LOCKED (Lord Ashby's key)", "Library: LOCKED (Lord Ashby's key)")],
        ["8:11", L("Library: OPENED (master key)", "Library: OPENED (MASTER key)", "Library: OPENED (MASTER key)")],
        ["8:40", L("Room 7: guest IN", "Room 7: door opened, guest IN", "Room 7: door opened, guest IN")],
      ],
      gist: L("The master key opened the library at 8:11. Room 7 was empty.", "The master key opened the library at 8:11, in the dark. And Room 7 was empty from 7:55 to 8:40.", "The library was opened with the master key at 8:11, during the power cut. Room 7, meanwhile, stood empty from 7:55 to 8:40."), focus: L("past simple", "past simple, times", "passive") },
    { id: "pip", kind: "witness", title: "The bellboy's story", batch: 2, from: "Pip, the bellboy",
      lines: [
        L("In the dark I ran to the hall.", "When the lights went out, I ran to the hall to find candles.", "When the lights went out, I ran to the hall to fetch candles."),
        L("The clock was open. Mr Cobble was not there!", "The clock was open and the tools were on the floor, but Mr Cobble wasn't there.", "The clock stood open with the tools scattered on the floor, but Mr Cobble was nowhere to be seen."),
        L("Then he came down the stairs.", "He came down the stairs just after the lights came back.", "He came down the stairs just after the lights had come back on."),
      ],
      gist: L("Mr Cobble was not in the hall in the dark.", "During the power cut Mr Cobble was not in the hall. He was upstairs.", "During the power cut Mr Cobble was not in the hall at all: he had gone upstairs."), focus: L("past simple negative", "past simple + just after", "past perfect") },
  ];

  const why = {
    room: L("Her room was empty from 7:55 to 8:40. She was not in her room!", "Her room was empty from 7:55 to 8:40, so she can't have been writing letters there.", "Her room stood empty from 7:55 to 8:40, so she cannot have been writing letters in it."),
    kitchen: L("The cook saw her in the kitchen. She was not in her room!", "The cook saw her in the kitchen at ten past eight, so she wasn't in her room.", "The cook caught her in the kitchen at ten past eight, so she was certainly not in her room."),
    cake: L("OK! I was in the kitchen. I ate the cake. I am sorry!", "All right! I went down to the kitchen and ate the chocolate cake. Please don't tell the cook!", "Oh, very well! I crept down to the kitchen and ate the chocolate cake. I was too embarrassed to say so."),
  };

  const file: CaseFile = {
    id: "lights-out", title: "The Night the Lights Went Out", cover: murder ? "murder" : "theft", band: (b as Band),
    brief: murder
      ? [L("", "A storm. Hotel Midnight. At ten past eight every light went out.", "A storm over Hotel Midnight. At ten past eight every light in the building went out."),
         L("", "At half past eight Lord Ashby, the owner, was found dead in the library.", "At half past eight Lord Ashby, the hotel's owner, was found dead in the locked library."),
         L("", "Nobody has left the hotel. Five people were close by.", "The bridge is flooded and nobody has left. Five people were close enough to have done it.")]
      : [L("It is a stormy night at Hotel Midnight.", "A storm. Hotel Midnight. At ten past eight every light went out.", "A storm over Hotel Midnight. At ten past eight every light in the building went out."),
         L("At ten past eight the lights went out.", "At half past eight the library safe was open, and the Moon Diamond was gone.", "At half past eight the library safe was found open, and the famous Moon Diamond had gone."),
         L("Now the Moon Diamond is gone! Who took it?", "Nobody has left the hotel. Five people were close by.", "The bridge is flooded and nobody has left. Five people were close enough to have taken it.")],
    mission: V(L("Find out who took the diamond.", "Find out who took the diamond, why, and how you know.", "Establish who took the diamond, why, and how you can prove it."), L("", "Find out who did it, why, and how you know.", "Establish who did it, why, and how you can prove it.")),
    victim: { name: "Lord Ashby", about: L("He owns Hotel Midnight and the Moon Diamond.", "He owns Hotel Midnight and its famous Moon Diamond.", "The owner of Hotel Midnight and of its famous Moon Diamond.") },
    suspects, statements, evidence,
    contradictions: [
      { id: "c-room", statement: "thimble-says", evidence: "keylog", key: false, why: why.room, reply: why.cake },
      { id: "c-kitchen", statement: "thimble-says", evidence: "cook", key: false, why: why.kitchen, reply: why.cake },
      { id: "c-frame", statement: "cobble-saw", evidence: "photo", key: false,
        why: L("At 8:10 Mrs Whistle was in the greenhouse. Mr Cobble did not see her at the library!", "At 8:10 Mrs Whistle was in the greenhouse, so Mr Cobble can't have seen her at the library door.", "At 8:10 Mrs Whistle was in the greenhouse, so Mr Cobble cannot have seen her at the library door. Why would he invent it?"),
        reply: L("Oh... It was dark. I made a mistake.", "Oh... It was dark. Perhaps I made a mistake.", "Ah. It was rather dark. Perhaps I was mistaken.") },
      { id: "k-key", statement: "cobble-says", evidence: "keylog", key: true,
        why: L("The master key opened the library at 8:11. Mr Cobble has the master key. He left the hall!", "The master key opened the library at 8:11, and Mr Cobble keeps the master key. He can't have been in the hall.", "The library was opened with the master key at 8:11, and the master key is kept by Mr Cobble. He cannot have been in the hall."),
        reply: L("I... I only went to look at the windows!", "I... I only went up to check the windows!", "I... I merely went up to see that the windows were shut!") },
      { id: "k-pip", statement: "cobble-says", evidence: "pip", key: true,
        why: L("Pip was in the hall. Mr Cobble was not there. He came down the stairs!", "Pip was in the hall during the power cut, and Mr Cobble wasn't there. He came down the stairs afterwards.", "Pip was in the hall throughout the power cut and Mr Cobble was not. He was seen coming down the stairs afterwards."),
        reply: L("I... I only went to look at the windows!", "I... I only went up to check the windows!", "I... I merely went up to see that the windows were shut!") },
      ...(full ? [{ id: "k-saw", statement: "cobble-saw", evidence: "map", key: true,
        why: L("", "You can't see the library door from the hall. If he saw it, he must have been upstairs.", "The library door cannot be seen from the hall. If he saw it, he must have been upstairs himself."),
        reply: L("", "Did I say the library door? I meant... the stairs.", "Did I say the library door? I meant, of course, the stairs.") }] : []),
    ],
    clears: [
      { suspect: "whistle", evidence: "photo", why: L("She was in the greenhouse at 8:10.", "At 8:10 she was in the greenhouse, far from the library.", "At 8:10 she was in the greenhouse, too far from the library to have reached it in the dark.") },
      { suspect: "pond", evidence: "cook", why: L("The piano did not stop.", "The piano never stopped, so he never left it.", "The piano never stopped, so he can never have left it.") },
      { suspect: "thimble", evidence: "cook", why: L("She was in the kitchen in the dark.", "She was in the kitchen with the cook during the power cut.", "She was in the kitchen with the cook for the whole of the power cut.") },
      ...(full ? [{ suspect: "ripple", evidence: "bill", why: L("", "He did not leave his table.", "He did not leave his table at any time.") }] : []),
    ],
    culprit: "cobble",
    motives: [
      { id: "m-garden", suspect: "whistle", text: L("To save the garden.", "To save the garden from Lord Ashby's car park.", "To save the garden from Lord Ashby's car park.") },
      { id: "m-pay", suspect: "pond", text: L("Because Lord Ashby pays less for the music.", "Because Lord Ashby cut the pianist's pay.", "In revenge for the pianist's pay being cut.") },
      { id: "m-museum", suspect: "thimble", text: L("To have the diamond for a museum.", "To get the Moon Diamond for a museum.", "To obtain the Moon Diamond for a museum.") },
      ...(full ? [{ id: "m-bill", suspect: "ripple", text: L("", "Because Lord Ashby had not paid the doctor.", "Because Lord Ashby had failed to pay the doctor for a year.") }] : []),
      { id: "m-hotel", suspect: "cobble", text: L("To stop Lord Ashby selling the hotel.", "To stop Lord Ashby from selling the hotel.", "To prevent Lord Ashby from selling the hotel.") },
    ],
    supports: ["keylog", "pip", "keys", "letter", "oil", "card", "door", ...(full ? ["map"] : [])],
    alibi: {
      ask: L("Which fact shows that somebody lied about the dark?", "Which fact breaks the guilty person's alibi?", "Which fact destroys the guilty person's alibi?"),
      right: "a-key",
      options: [
        { id: "a-key", text: L("The master key opened the library at 8:11.", "The master key opened the library at 8:11, and only one person keeps it.", "The library was opened with the master key at 8:11, and only one person holds that key.") },
        { id: "a-piano", text: L("The piano stopped in the dark.", "The piano stopped during the power cut.", "The piano fell silent during the power cut.") },
        { id: "a-lantern", text: L("There was no lantern in the greenhouse.", "There was no lantern in the greenhouse at 8:10.", "No lantern was burning in the greenhouse at 8:10.") },
        ...(full ? [{ id: "a-table", text: L("", "The doctor left his table before the ice cream came.", "The doctor had left his table before the ice cream was served.") }] : []),
      ],
    },
    timeline: [
      { id: "t-lock", time: "8:00", ask: true, text: L("Lord Ashby locks the library.", "Lord Ashby locks the library.", "Lord Ashby locks the library.") },
      { id: "t-clock", time: "8:05", text: L("The hall clock stops.", "The hall clock is opened and stops.", "The hall clock is opened and stops.") },
      { id: "t-dark", time: "8:10", ask: true, text: L("The lights go out.", "The lights go out.", "The lights go out.") },
      { id: "t-key", time: "8:11", ask: true, text: L("The master key opens the library.", "The master key opens the library.", "The library is opened with the master key.") },
      { id: "t-light", time: "8:15", ask: true, text: L("The lights come back.", "The lights come back, and Mr Cobble comes down the stairs.", "The lights come back, and Mr Cobble is seen coming down the stairs.") },
      { id: "t-found", time: "8:30", ask: full, text: V(L("The diamond is gone.", "The safe is found open.", "The safe is found open."), L("", "Lord Ashby is found.", "Lord Ashby is found.")) },
    ],
    say: {
      frame: L("We think it was ___, because ___.", "We accuse ___ because ___. The proof is ___.", "We accuse ___ because ___. This is proved by ___."),
      answer: L("I think {name} took the diamond.", "{name} must have gone into the library during the power cut.", "{name} can't have been telling the truth about that night."),
    },
    rubric: { culprit: 10, motive: 5, evidence: 9, alibi: 6, timeline: 5, say: 5 },
    confession: V(
      L("I hid the diamond in the big clock. I love this hotel!", "I hid the diamond inside the big clock. Without it, he couldn't sell the hotel. This hotel is my home!", "I hid the diamond inside the big clock. Without it he could never have sold the hotel, and this hotel is my home!"),
      L("", "Yes, it was me. He was going to sell my home. Thirty years, and he sold it in one letter.", "Yes, it was I. He was going to sell my home. Thirty years, and he ended them in a single letter.")),
    caught: V(
      L("The diamond is in the clock! Well done, detectives.", "The Moon Diamond is found inside the hall clock. Well reasoned, detectives.", "The Moon Diamond is recovered from inside the hall clock. Admirably reasoned, detectives."),
      L("", "Inspector Wick leads Mr Cobble away. Well reasoned, detectives.", "Inspector Wick leads Mr Cobble away. Admirably reasoned, detectives.")),
    escaped: V(
      L("No! It was Mr Cobble. The diamond was in the clock!", "It was Mr Cobble all along. While you were looking at the wrong guest, he slipped away with the diamond.", "It was Mr Cobble all along. While you accused the wrong guest, he slipped away into the storm with the diamond."),
      L("", "It was Mr Cobble all along. While you were looking at the wrong guest, he slipped away into the storm.", "It was Mr Cobble all along. While you accused the wrong guest, he slipped away into the storm.")),
    twist: L("Detectives! New evidence is here: the door locks, and the bellboy.", "Detectives! New evidence has arrived: the lock company's record of every door, and the bellboy wants to talk.", "Detectives! Fresh evidence has arrived: the lock company's record of every door, and the bellboy is asking to speak to you."),
  };
  return file;
}
