// Daily reading scripts, teen band (grades 7 and up: Sun Class). The school's own text:
// three or four sentences of at most 22 words, 38-55 words in all, one sentence a line.
// Each script mixes the sounds Vietnamese learners find hard (final consonants and
// clusters, TH, SH, ZH, CH and J, V and W, R and L, long and short vowels, OY). No names,
// no book or exam text. scripts/pgtest/voice-scripts.test.mjs checks every script.
import type { DailyScript } from "@/lib/voiceScripts";

export const TEEN_SCRIPTS: DailyScript[] = [
  {
    id: "teen-01", band: "teen", title: "Morning routines",
    lines: [
      { text: "Some people jump out of bed the moment their alarm rings, while others need several minutes to wake up properly." },
      { text: "I usually stretch first, drink a glass of water and check the weather forecast." },
      { text: "Those few quiet minutes make the rest of the day feel calmer." },
    ],
  },
  {
    id: "teen-02", band: "teen", title: "Learning a new skill",
    lines: [
      { text: "Last year I decided to learn the guitar, even though my fingers hurt for the first few weeks." },
      { text: "I practised every evening and slowly started to recognise chords and rhythms." },
      { text: "The most valuable lesson was that patience matters more than talent." },
    ],
  },
  {
    id: "teen-03", band: "teen", title: "City and countryside",
    lines: [
      { text: "Living in a busy city has obvious advantages, such as good transport, shops and entertainment." },
      { text: "However, my grandparents' village offers something different: clean air, fresh vegetables and peaceful evenings." },
      { text: "Ideally, I would spend the week in the city and weekends in the country." },
    ],
  },
  {
    id: "teen-04", band: "teen", title: "Saving energy",
    lines: [
      { text: "Small changes at home can save a surprising amount of energy each month." },
      { text: "We switch off lights when we leave a room and unplug chargers we are not using." },
      { text: "My younger brother checks that the taps are closed while he brushes his teeth." },
    ],
  },
  {
    id: "teen-05", band: "teen", title: "A night train",
    lines: [
      { text: "The most memorable journey I have taken was a night train to the central highlands." },
      { text: "I shared a narrow cabin with three strangers who quickly became friends." },
      { text: "We exchanged stories, snacks and advice until the sun rose over the misty hills." },
    ],
  },
  {
    id: "teen-06", band: "teen", title: "Screens and sleep",
    lines: [
      { text: "Social media helps us stay in touch with friends, but it can also steal our attention." },
      { text: "I have started to switch off notifications after nine in the evening." },
      { text: "Since then, I sleep better and read more books than before." },
    ],
  },
  {
    id: "teen-07", band: "teen", title: "Volunteering",
    lines: [
      { text: "Every month, our class volunteers at a shelter for abandoned dogs and cats." },
      { text: "We wash the animals, clean their cages and take the friendliest ones for long walks." },
      { text: "It is exhausting work, but the pleasure on their faces makes every visit worthwhile." },
    ],
  },
  {
    id: "teen-08", band: "teen", title: "Why we read",
    lines: [
      { text: "Reading fiction allows us to experience lives that are completely different from our own." },
      { text: "A good novel can transport you to another century or a distant planet." },
      { text: "I usually read a few chapters before bed, which helps me relax after a stressful day." },
    ],
  },
  {
    id: "teen-09", band: "teen", title: "Healthy eating",
    lines: [
      { text: "Eating well does not mean giving up every treat you enjoy." },
      { text: "Nutritionists suggest filling half your plate with vegetables and choosing water instead of sugary drinks." },
      { text: "Small, consistent habits usually matter more than strict diets." },
      { text: "My family now cooks fresh dinners together on most weekdays." },
    ],
  },
  {
    id: "teen-10", band: "teen", title: "Teamwork",
    lines: [
      { text: "Last term, our class worked in teams to design a small vegetable garden." },
      { text: "At first, we argued about almost everything, from the shape of the beds to the watering schedule." },
      { text: "Eventually we learned to listen, divide the jobs fairly and celebrate each small success." },
    ],
  },
  {
    id: "teen-11", band: "teen", title: "The street market",
    lines: [
      { text: "On weekend mornings, the street market near my house fills with noise and colour." },
      { text: "Sellers shout prices, motorbikes squeeze through narrow lanes, and the smell of fresh bread drifts through the air." },
      { text: "I enjoy watching ordinary life in such a lively place." },
    ],
  },
  {
    id: "teen-12", band: "teen", title: "Television then and now",
    lines: [
      { text: "When my parents were young, the whole family watched the same television programme every evening." },
      { text: "Today, each of us usually watches something different on our own screen." },
      { text: "I sometimes miss those shared evenings, when everyone laughed at the same jokes." },
    ],
  },
  {
    id: "teen-13", band: "teen", title: "Before an exam",
    lines: [
      { text: "The week before an important exam can feel extremely stressful." },
      { text: "I have found that short daily reviews work better than one long night of revision." },
      { text: "I also try to sleep properly, because a tired brain forgets things quickly." },
    ],
  },
  {
    id: "teen-14", band: "teen", title: "Public transport",
    lines: [
      { text: "In many large cities, public transport is faster and cheaper than driving a private car." },
      { text: "Buses and trains also produce less pollution per passenger." },
      { text: "If more people chose them, our streets would be quieter and the air much cleaner." },
    ],
  },
  {
    id: "teen-15", band: "teen", title: "An autumn festival",
    lines: [
      { text: "The festival I look forward to most is held in the middle of autumn, under a full moon." },
      { text: "Children carry glowing lanterns through the streets while drums echo between the houses." },
      { text: "Families share sweet cakes, and even shy neighbours join in the celebration." },
    ],
  },
  {
    id: "teen-16", band: "teen", title: "A changing climate",
    lines: [
      { text: "Over the past few decades, summers in many countries have become noticeably hotter and drier." },
      { text: "Scientists explain that rising temperatures also bring heavier storms and longer droughts." },
      { text: "Planting trees and protecting rivers are practical ways for communities to respond." },
    ],
  },
  {
    id: "teen-17", band: "teen", title: "Caring for a pet",
    lines: [
      { text: "Having a pet sounds like fun, but it is also a serious responsibility." },
      { text: "Dogs need daily exercise, cats need clean litter, and fish need fresh water every week." },
      { text: "Before choosing an animal, a family should think about time, space and money." },
    ],
  },
  {
    id: "teen-18", band: "teen", title: "Learning from mistakes",
    lines: [
      { text: "Nobody enjoys making mistakes, especially in front of the whole class." },
      { text: "Yet every error shows us exactly which part of a skill still needs work." },
      { text: "Teachers often say that a brave question is worth more than a silent guess." },
    ],
  },
  {
    id: "teen-19", band: "teen", title: "The ocean",
    lines: [
      { text: "The ocean covers most of our planet, yet we have explored only a small part of it." },
      { text: "Deep below the surface live strange creatures that glow in complete darkness." },
      { text: "Protecting these waters from plastic and oil is a responsibility we all share." },
    ],
  },
  {
    id: "teen-20", band: "teen", title: "Choosing a career",
    lines: [
      { text: "Choosing a future career is one of the biggest decisions a young person makes." },
      { text: "Some students know exactly what they want, while others need time to explore." },
      { text: "Talking to adults about their jobs is a useful way to start." },
    ],
  },
  {
    id: "teen-21", band: "teen", title: "Cooking at home",
    lines: [
      { text: "Cooking a meal from scratch is more satisfying than ordering a takeaway." },
      { text: "Last weekend I made a vegetable soup with fresh ginger, garlic and lemongrass." },
      { text: "It took almost two hours, but my whole family asked for a second bowl." },
    ],
  },
  {
    id: "teen-22", band: "teen", title: "On the team",
    lines: [
      { text: "Joining the school volleyball team taught me far more than how to serve and spike." },
      { text: "I learned to stay calm under pressure and to trust my teammates completely." },
      { text: "Even when we lose, we always shake hands and thank the other side." },
    ],
  },
  {
    id: "teen-23", band: "teen", title: "Libraries today",
    lines: [
      { text: "Some people believe libraries belong to the past, yet ours is busier than ever." },
      { text: "Besides books, it offers free internet, study rooms and weekend workshops for teenagers." },
      { text: "I often meet my classmates there to revise together in peace and quiet." },
    ],
  },
  {
    id: "teen-24", band: "teen", title: "Quiet hobbies",
    lines: [
      { text: "Everyone needs a hobby that has nothing to do with marks or exams." },
      { text: "My cousin builds model ships, and my neighbour knits warm scarves for her grandchildren." },
      { text: "These quiet activities help the mind rest and recover after a busy week." },
    ],
  },
  {
    id: "teen-25", band: "teen", title: "Measuring success",
    lines: [
      { text: "People measure success in very different ways." },
      { text: "For some, it means a large salary or a famous job title." },
      { text: "For others, it is a happy family, good health or the freedom to travel." },
      { text: "Personally, I believe success is simply enjoying what you do each day." },
    ],
  },
  {
    id: "teen-26", band: "teen", title: "The rainy season",
    lines: [
      { text: "During the rainy season, sudden storms can turn quiet streets into rivers within minutes." },
      { text: "Motorbike riders pull plastic sheets over their heads and keep going." },
      { text: "Strangely, I enjoy the fresh smell of the air once the thunder has passed." },
    ],
  },
  {
    id: "teen-27", band: "teen", title: "Small kindnesses",
    lines: [
      { text: "Small acts of kindness can change someone's whole day, and they usually spread." },
      { text: "Holding a door open, sharing an umbrella or thanking a bus driver costs nothing." },
      { text: "Research suggests that kind people also tend to feel happier and less stressed themselves." },
    ],
  },
  {
    id: "teen-28", band: "teen", title: "Technology in class",
    lines: [
      { text: "Tablets and interactive whiteboards have changed the way many lessons are taught." },
      { text: "Students can watch short videos, vote in quizzes and share their work instantly." },
      { text: "Still, I believe a good teacher matters far more than any screen." },
      { text: "Technology is a useful tool, not a replacement for real conversation." },
    ],
  },
  {
    id: "teen-29", band: "teen", title: "At the museum",
    lines: [
      { text: "Last month our class visited the history museum in the old quarter of the city." },
      { text: "We studied ancient pottery, bronze drums and treasures found along the river." },
      { text: "The guide explained how each object was discovered, cleaned and carefully measured." },
    ],
  },
  {
    id: "teen-30", band: "teen", title: "Looking ahead",
    lines: [
      { text: "Next year brings new subjects, new teachers and probably more homework than ever." },
      { text: "I am both excited and a little nervous about the challenges that are waiting ahead." },
      { text: "Whatever happens, I want to keep asking questions and enjoying every lesson." },
    ],
  },
];
