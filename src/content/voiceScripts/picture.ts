// Daily reading scripts, picture band (grades 1-3: Mars, Venus). The school's own text.
// Easiest first: scripts 01-10 use two to four very common words a line, for children
// who are only starting to read; the youngest classes (Mars, ages 5-6) read only these ten
// (src/lib/voiceScripts.ts, classReadsEarly). Every line has one picture (an emoji from
// Unicode 11 or earlier, so older tablets show it). No names, no book text.
// Long enough for the lesson monitor (scripts/lesson-monitor/rollcall.py, script part): it counts
// a reading's speech in stretches from 0.8 s, bridging pauses of up to 0.6 s on the child's own
// mic, and keeps a picture-band reading from 5 s of speech (8 s for junior and teen); a reading
// under 8 s never teaches a voiceprint by itself, the teacher decides. Still, every line carries
// at least five syllables (six from script 11 on), every script at least thirty, and the
// Vietnamese line asks for each line in one go. scripts/pgtest/voice-scripts.test.mjs checks
// every script (it still holds the stricter old 1.5 s / 8 s model, a margin to spare).
import type { DailyScript } from "@/lib/voiceScripts";

const EASY = "Con nhìn tranh, đọc to và đọc liền cả dòng nhé.";
const READ = "Con đọc to, rõ, mỗi dòng đọc liền một hơi nhé.";

export const PICTURE_SCRIPTS: DailyScript[] = [
  {
    id: "picture-01", band: "picture", title: "My kitten", vi: EASY,
    lines: [
      { text: "Hello, little kitten!", picture: "🐱" },
      { text: "She is very soft.", picture: "🐾" },
      { text: "Her eyes are yellow.", picture: "👀" },
      { text: "She drinks warm water.", picture: "💧" },
      { text: "She sleeps all morning.", picture: "💤" },
      { text: "I love my kitten.", picture: "💛" },
    ],
  },
  {
    id: "picture-02", band: "picture", title: "The yellow bus", vi: EASY,
    lines: [
      { text: "Look, a yellow bus!", picture: "🚌" },
      { text: "It is very long.", picture: "🚌" },
      { text: "It goes very fast.", picture: "💨" },
      { text: "The bus driver waves.", picture: "😃" },
      { text: "Stand and wave, hello!", picture: "👋" },
      { text: "Bye bye, yellow bus!", picture: "👋" },
    ],
  },
  {
    id: "picture-03", band: "picture", title: "My fish", vi: EASY,
    lines: [
      { text: "My fish is orange.", picture: "🐠" },
      { text: "It swims all around!", picture: "🌊" },
      { text: "It has tiny fins.", picture: "🐟" },
      { text: "I give it dinner.", picture: "😋" },
      { text: "Look, little bubbles!", picture: "✨" },
      { text: "Shh, it is sleepy.", picture: "💤" },
    ],
  },
  {
    id: "picture-04", band: "picture", title: "Apples", vi: EASY,
    lines: [
      { text: "I like red apples.", picture: "🍎" },
      { text: "This apple is green.", picture: "🍏" },
      { text: "That apple is red.", picture: "🍎" },
      { text: "I wash the apples.", picture: "💧" },
      { text: "Crunchy, juicy apples!", picture: "😋" },
      { text: "Apples are the best!", picture: "😊" },
    ],
  },
  {
    id: "picture-05", band: "picture", title: "Rain", vi: EASY,
    lines: [
      { text: "Look, it is raining.", picture: "☔" },
      { text: "Get your rubber boots.", picture: "👢" },
      { text: "Get your yellow coat.", picture: "🧥" },
      { text: "Hold my hand tightly.", picture: "🤗" },
      { text: "Jump in the puddle!", picture: "💦" },
      { text: "Wet feet, happy me!", picture: "😊" },
    ],
  },
  {
    id: "picture-06", band: "picture", title: "My toys", vi: EASY,
    lines: [
      { text: "My little toy box.", picture: "📦" },
      { text: "A round yellow ball.", picture: "⚽" },
      { text: "A robot, a truck.", picture: "🤖" },
      { text: "Sharing makes us happy.", picture: "🤗" },
      { text: "I put them away.", picture: "🧸" },
      { text: "Hooray, the best toys!", picture: "🎉" },
    ],
  },
  {
    id: "picture-07", band: "picture", title: "Breakfast", vi: EASY,
    lines: [
      { text: "Good morning to you!", picture: "🌞" },
      { text: "I eat yummy eggs.", picture: "🥚" },
      { text: "I drink orange juice.", picture: "🥤" },
      { text: "Toast with butter, please.", picture: "🍞" },
      { text: "My teeth are shiny.", picture: "😁" },
      { text: "Ready for school now!", picture: "🎒" },
    ],
  },
  {
    id: "picture-08", band: "picture", title: "The park", vi: EASY,
    lines: [
      { text: "Let's go outside now!", picture: "🌳" },
      { text: "It is sunny today.", picture: "🌞" },
      { text: "I run around fast.", picture: "🏃" },
      { text: "My swing goes higher.", picture: "😄" },
      { text: "We sit under trees.", picture: "🌳" },
      { text: "What a lovely day!", picture: "🎉" },
    ],
  },
  {
    id: "picture-09", band: "picture", title: "Bath time", vi: EASY,
    lines: [
      { text: "Bath time with bubbles!", picture: "🛁" },
      { text: "Nice warm water, please.", picture: "💧" },
      { text: "Washing hands and feet.", picture: "🧼" },
      { text: "I wash my tummy.", picture: "🧽" },
      { text: "Look at the bubbles!", picture: "✨" },
      { text: "Clean and happy me!", picture: "😊" },
    ],
  },
  {
    id: "picture-10", band: "picture", title: "Good night", vi: EASY,
    lines: [
      { text: "The moon is shining.", picture: "🌙" },
      { text: "Many stars are out.", picture: "⭐" },
      { text: "We read funny books.", picture: "📖" },
      { text: "I hug my teddy.", picture: "🧸" },
      { text: "My pillow is soft.", picture: "💤" },
      { text: "Good night, sleepy head!", picture: "🌛" },
    ],
  },
  {
    id: "picture-11", band: "picture", title: "At the zoo", vi: READ,
    lines: [
      { text: "We visit the zoo today.", picture: "🐾" },
      { text: "The hungry lion has big teeth.", picture: "🦁" },
      { text: "The zebra has black stripes.", picture: "🦓" },
      { text: "The giraffe eats green leaves.", picture: "🦒" },
      { text: "The monkeys jump around.", picture: "🐒" },
    ],
  },
  {
    id: "picture-12", band: "picture", title: "My garden", vi: READ,
    lines: [
      { text: "Come and see my garden.", picture: "🌻" },
      { text: "Lovely red roses grow here.", picture: "🌹" },
      { text: "The grass is very green.", picture: "🌱" },
      { text: "A frog jumps on a branch.", picture: "🐸" },
      { text: "Three birds are singing sweetly.", picture: "🐦" },
    ],
  },
  {
    id: "picture-13", band: "picture", title: "Shapes", vi: READ,
    lines: [
      { text: "A bouncy ball is round.", picture: "⚽" },
      { text: "A box has six flat sides.", picture: "📦" },
      { text: "Every star has five points.", picture: "⭐" },
      { text: "This cheese is a triangle.", picture: "🧀" },
      { text: "Which shape is your favourite?", picture: "🤔" },
    ],
  },
  {
    id: "picture-14", band: "picture", title: "Brush your teeth", vi: READ,
    lines: [
      { text: "Take your toothbrush and toothpaste.", picture: "🦷" },
      { text: "Brush up and down slowly.", picture: "😁" },
      { text: "Brush them gently, front and back.", picture: "😁" },
      { text: "Rinse your mouth with water.", picture: "💧" },
      { text: "Smile! Your teeth are shiny.", picture: "✨" },
    ],
  },
  {
    id: "picture-15", band: "picture", title: "Snack time", vi: READ,
    lines: [
      { text: "I am very hungry now.", picture: "😋" },
      { text: "Can I have some healthy snacks?", picture: "🍪" },
      { text: "I want a banana.", picture: "🍌" },
      { text: "And a glass of cold milk.", picture: "🥛" },
      { text: "Thank you very, very much!", picture: "😊" },
    ],
  },
  {
    id: "picture-16", band: "picture", title: "The beach", vi: READ,
    lines: [
      { text: "Today we visit the beach.", picture: "🌊" },
      { text: "The yellow sand is hot.", picture: "🌞" },
      { text: "I find a pretty shell.", picture: "🐚" },
      { text: "Daddy swims in the sea.", picture: "🏊" },
      { text: "We build a big sandcastle.", picture: "🏰" },
    ],
  },
  {
    id: "picture-17", band: "picture", title: "Animal sounds", vi: READ,
    lines: [
      { text: "The happy cow says moo.", picture: "🐮" },
      { text: "The woolly sheep says baa.", picture: "🐑" },
      { text: "Little ducks say quack, quack.", picture: "🦆" },
      { text: "My puppy barks, woof, woof!", picture: "🐶" },
      { text: "The baby chick says cheep, cheep.", picture: "🐤" },
    ],
  },
  {
    id: "picture-18", band: "picture", title: "Getting dressed", vi: READ,
    lines: [
      { text: "First I put on my socks.", picture: "🧦" },
      { text: "My shirt and denim jeans.", picture: "👖" },
      { text: "Where is my other shoe?", picture: "👟" },
      { text: "Under the bed, hooray!", picture: "👀" },
      { text: "Now I am dressed and ready.", picture: "👕" },
    ],
  },
  {
    id: "picture-19", band: "picture", title: "My family", vi: READ,
    lines: [
      { text: "This is my family.", picture: "👪" },
      { text: "My mother measures the rice.", picture: "🍚" },
      { text: "My father cooks fish for dinner.", picture: "🐟" },
      { text: "My brother plays the drums.", picture: "🥁" },
      { text: "I love them most of all.", picture: "💛" },
    ],
  },
  {
    id: "picture-20", band: "picture", title: "The toy shop", vi: READ,
    lines: [
      { text: "Look, a lovely toy shop!", picture: "🏪" },
      { text: "A robot walks and talks.", picture: "🤖" },
      { text: "A teddy has blue shoes.", picture: "🧸" },
      { text: "A boy points at the train.", picture: "👦" },
      { text: "I choose a jigsaw puzzle.", picture: "🧩" },
    ],
  },
  {
    id: "picture-21", band: "picture", title: "After the rain", vi: READ,
    lines: [
      { text: "The rain has stopped at last.", picture: "☔" },
      { text: "Look, there is a rainbow!", picture: "🌈" },
      { text: "Red and orange come first.", picture: "🍊" },
      { text: "Then yellow, green and blue.", picture: "💛" },
      { text: "Violet is at the end.", picture: "💜" },
    ],
  },
  {
    id: "picture-22", band: "picture", title: "My bike", vi: READ,
    lines: [
      { text: "My new bike is the best.", picture: "🚲" },
      { text: "It is shiny silver.", picture: "✨" },
      { text: "I ride along the path.", picture: "🚲" },
      { text: "Ring, ring, ring goes the bell!", picture: "🔔" },
      { text: "I always wear my helmet.", picture: "😊" },
    ],
  },
  {
    id: "picture-23", band: "picture", title: "On the farm", vi: READ,
    lines: [
      { text: "Piglets play on the farm.", picture: "🐷" },
      { text: "The busy hens lay eggs.", picture: "🐔" },
      { text: "The horse eats yellow hay.", picture: "🐴" },
      { text: "The farmer drives a tractor.", picture: "🚜" },
      { text: "The sheep chew the green grass.", picture: "🐑" },
    ],
  },
  {
    id: "picture-24", band: "picture", title: "My birthday", vi: READ,
    lines: [
      { text: "Today is my birthday!", picture: "🎂" },
      { text: "I am seven years old.", picture: "🎈" },
      { text: "Look at my chocolate cake.", picture: "🍰" },
      { text: "My friends bring lovely presents.", picture: "🎁" },
      { text: "We sing and clap our hands.", picture: "🎉" },
    ],
  },
  {
    id: "picture-25", band: "picture", title: "Vegetables", vi: READ,
    lines: [
      { text: "Vegetables are good for you.", picture: "🥦" },
      { text: "Orange carrots help your eyes.", picture: "🥕" },
      { text: "Corn is sweet and yellow.", picture: "🌽" },
      { text: "I like crunchy cucumbers.", picture: "🥒" },
      { text: "Potatoes taste nice too.", picture: "🥔" },
    ],
  },
  {
    id: "picture-26", band: "picture", title: "Treasure hunt", vi: READ,
    lines: [
      { text: "We have a treasure map.", picture: "📜" },
      { text: "Walk past the big old tree.", picture: "🌳" },
      { text: "Dig in the sand below.", picture: "👇" },
      { text: "What is inside the box?", picture: "📦" },
      { text: "Gold coins! What a treasure!", picture: "💰" },
    ],
  },
  {
    id: "picture-27", band: "picture", title: "Television", vi: READ,
    lines: [
      { text: "We usually watch television.", picture: "📺" },
      { text: "Today there is a show.", picture: "📺" },
      { text: "It is about a clever owl.", picture: "🦉" },
      { text: "The owl can count to three.", picture: "🦉" },
      { text: "Then the sleepy owl rests.", picture: "😴" },
    ],
  },
  {
    id: "picture-28", band: "picture", title: "The weather", vi: READ,
    lines: [
      { text: "Is it sunny or windy?", picture: "⛅" },
      { text: "Is it cold or very warm?", picture: "⛄" },
      { text: "Today it is very wet.", picture: "☔" },
      { text: "Thick clouds cover the sky.", picture: "⛅" },
      { text: "I usually take my umbrella.", picture: "🌂" },
    ],
  },
  {
    id: "picture-29", band: "picture", title: "Little insects", vi: READ,
    lines: [
      { text: "Look at the little ant.", picture: "🐜" },
      { text: "It carries a big leaf.", picture: "🍃" },
      { text: "A busy bee buzzes past.", picture: "🐝" },
      { text: "A beetle walks on sticks.", picture: "🐞" },
      { text: "A butterfly lands on my hand.", picture: "🦋" },
    ],
  },
  {
    id: "picture-30", band: "picture", title: "Helping at home", vi: READ,
    lines: [
      { text: "I like helping at home.", picture: "🏠" },
      { text: "I put away my toys.", picture: "🧸" },
      { text: "I wash the dirty plates.", picture: "🧽" },
      { text: "I measure the rice for dinner.", picture: "🍚" },
      { text: "Mummy says, thank you, darling!", picture: "💛" },
    ],
  },
];
