// Daily reading scripts, picture band (grades 1-3: Mars, Venus). The school's own text.
// Easiest first: scripts 01-10 use two to four very common words a line, for children
// who are only starting to read (Mars, ages 5-6). Every line has one picture (an emoji
// from Unicode 11 or earlier, so older tablets show it). No names, no book text.
// scripts/pgtest/voice-scripts.test.mjs checks every script.
import type { DailyScript } from "@/lib/voiceScripts";

const EASY = "Con đọc to, rõ từng dòng nhé. Đọc chậm cũng được.";
const READ = "Con nhìn tranh rồi đọc to, rõ từng dòng nhé.";

export const PICTURE_SCRIPTS: DailyScript[] = [
  {
    id: "picture-01", band: "picture", title: "My cat", vi: EASY,
    lines: [
      { text: "This is my cat.", picture: "🐱" },
      { text: "She is very soft.", picture: "🐾" },
      { text: "She drinks warm milk.", picture: "🥛" },
      { text: "She sleeps all day.", picture: "💤" },
      { text: "I love her most.", picture: "💛" },
    ],
  },
  {
    id: "picture-02", band: "picture", title: "The red bus", vi: EASY,
    lines: [
      { text: "Here is the bus.", picture: "🚌" },
      { text: "The bus is red.", picture: "🔴" },
      { text: "It goes so fast.", picture: "💨" },
      { text: "We stand and wave.", picture: "👋" },
      { text: "Bye bye, red bus!", picture: "🚌" },
    ],
  },
  {
    id: "picture-03", band: "picture", title: "My fish", vi: EASY,
    lines: [
      { text: "I have a fish.", picture: "🐟" },
      { text: "It is orange.", picture: "🐠" },
      { text: "It swims around.", picture: "🌊" },
      { text: "It has big eyes.", picture: "👀" },
      { text: "Shh, the fish sleeps.", picture: "💤" },
    ],
  },
  {
    id: "picture-04", band: "picture", title: "Apples", vi: EASY,
    lines: [
      { text: "I like apples.", picture: "🍎" },
      { text: "This apple is green.", picture: "🍏" },
      { text: "That apple is red.", picture: "🍎" },
      { text: "I wash them first.", picture: "💧" },
      { text: "Then I eat them.", picture: "😋" },
      { text: "Yum, yum, yum!", picture: "😊" },
    ],
  },
  {
    id: "picture-05", band: "picture", title: "Rain", vi: EASY,
    lines: [
      { text: "Look, it is raining.", picture: "☔" },
      { text: "Get your red boots.", picture: "👢" },
      { text: "Get your yellow coat.", picture: "🧥" },
      { text: "Jump in the puddle!", picture: "💦" },
      { text: "Splash, splash, splash!", picture: "💧" },
    ],
  },
  {
    id: "picture-06", band: "picture", title: "My toys", vi: EASY,
    lines: [
      { text: "I have six toys.", picture: "🧸" },
      { text: "A ball and blocks.", picture: "⚽" },
      { text: "Trucks and trains.", picture: "🚂" },
      { text: "We share our toys.", picture: "🤗" },
      { text: "Toys are the best!", picture: "🎉" },
    ],
  },
  {
    id: "picture-07", band: "picture", title: "Breakfast", vi: EASY,
    lines: [
      { text: "Good morning!", picture: "🌞" },
      { text: "I eat my eggs.", picture: "🥚" },
      { text: "I drink my juice.", picture: "🥤" },
      { text: "I have some toast.", picture: "🍞" },
      { text: "I brush my teeth.", picture: "😁" },
      { text: "Off to school!", picture: "🎒" },
    ],
  },
  {
    id: "picture-08", band: "picture", title: "The park", vi: EASY,
    lines: [
      { text: "Let's go out!", picture: "🌳" },
      { text: "The sun is hot.", picture: "🌞" },
      { text: "I run around.", picture: "🏃" },
      { text: "I swing up high.", picture: "😄" },
      { text: "Then we sit down.", picture: "🌳" },
      { text: "What a fun day!", picture: "🎉" },
    ],
  },
  {
    id: "picture-09", band: "picture", title: "Bath time", vi: EASY,
    lines: [
      { text: "It is bath time.", picture: "🛁" },
      { text: "Warm water, please.", picture: "💧" },
      { text: "I wash my hands.", picture: "🧼" },
      { text: "I wash my feet.", picture: "🦶" },
      { text: "Look at the bubbles!", picture: "✨" },
      { text: "Now I am clean.", picture: "😊" },
    ],
  },
  {
    id: "picture-10", band: "picture", title: "Good night", vi: EASY,
    lines: [
      { text: "The moon is up.", picture: "🌙" },
      { text: "The stars are out.", picture: "⭐" },
      { text: "We read two books.", picture: "📖" },
      { text: "I find my bear.", picture: "🧸" },
      { text: "Shh, good night!", picture: "🌛" },
      { text: "Sweet dreams!", picture: "💤" },
    ],
  },
  {
    id: "picture-11", band: "picture", title: "At the zoo", vi: READ,
    lines: [
      { text: "We hold hands at the zoo.", picture: "🐾" },
      { text: "A lion has big teeth.", picture: "🦁" },
      { text: "The zebra has black stripes.", picture: "🦓" },
      { text: "The giraffe eats green leaves.", picture: "🦒" },
      { text: "The monkeys jump and shout.", picture: "🐒" },
    ],
  },
  {
    id: "picture-12", band: "picture", title: "My garden", vi: READ,
    lines: [
      { text: "Come and see my garden.", picture: "🌻" },
      { text: "The roses are red.", picture: "🌹" },
      { text: "The grass is very green.", picture: "🌱" },
      { text: "A frog jumps on a branch.", picture: "🐸" },
      { text: "Three birds sing in the tree.", picture: "🐦" },
    ],
  },
  {
    id: "picture-13", band: "picture", title: "Shapes", vi: READ,
    lines: [
      { text: "A ball is round.", picture: "⚽" },
      { text: "A box has six sides.", picture: "📦" },
      { text: "A star has five points.", picture: "⭐" },
      { text: "This cheese is a triangle.", picture: "🧀" },
      { text: "Which shape do you like?", picture: "🤔" },
    ],
  },
  {
    id: "picture-14", band: "picture", title: "Brush your teeth", vi: READ,
    lines: [
      { text: "Take your toothbrush.", picture: "🦷" },
      { text: "Put on some toothpaste.", picture: "🦷" },
      { text: "Brush up and down.", picture: "😁" },
      { text: "Brush the front and back.", picture: "😁" },
      { text: "Rinse with water.", picture: "💧" },
      { text: "Smile! Your teeth shine.", picture: "✨" },
    ],
  },
  {
    id: "picture-15", band: "picture", title: "Snack time", vi: READ,
    lines: [
      { text: "I am hungry.", picture: "😋" },
      { text: "Can I have some snacks?", picture: "🍪" },
      { text: "I want a banana.", picture: "🍌" },
      { text: "And a glass of milk.", picture: "🥛" },
      { text: "Thank you very much!", picture: "😊" },
    ],
  },
  {
    id: "picture-16", band: "picture", title: "The beach", vi: READ,
    lines: [
      { text: "We go to the beach.", picture: "🌊" },
      { text: "The sand is hot.", picture: "🌞" },
      { text: "I find a pink shell.", picture: "🐚" },
      { text: "My dad swims in the sea.", picture: "🏊" },
      { text: "We build a big sandcastle.", picture: "🏰" },
    ],
  },
  {
    id: "picture-17", band: "picture", title: "Animal sounds", vi: READ,
    lines: [
      { text: "The cow says moo.", picture: "🐮" },
      { text: "The sheep says baa.", picture: "🐑" },
      { text: "Ducks say quack, quack.", picture: "🦆" },
      { text: "The dog says woof.", picture: "🐶" },
      { text: "The chick says cheep.", picture: "🐤" },
      { text: "The frog says ribbit.", picture: "🐸" },
    ],
  },
  {
    id: "picture-18", band: "picture", title: "Getting dressed", vi: READ,
    lines: [
      { text: "I put on my socks.", picture: "🧦" },
      { text: "I put on my shirt.", picture: "👕" },
      { text: "I put on my jeans.", picture: "👖" },
      { text: "Where is my other shoe?", picture: "👟" },
      { text: "Here it is, under the bed!", picture: "👀" },
    ],
  },
  {
    id: "picture-19", band: "picture", title: "My family", vi: READ,
    lines: [
      { text: "This is my family.", picture: "👪" },
      { text: "My mother measures the rice.", picture: "🍚" },
      { text: "My father cooks fish.", picture: "🐟" },
      { text: "My brother plays the drums.", picture: "🥁" },
      { text: "I love them the most!", picture: "💛" },
    ],
  },
  {
    id: "picture-20", band: "picture", title: "The toy shop", vi: READ,
    lines: [
      { text: "Look at the toy shop!", picture: "🏪" },
      { text: "A robot walks and talks.", picture: "🤖" },
      { text: "A teddy has blue shoes.", picture: "🧸" },
      { text: "A boy points at a train.", picture: "👦" },
      { text: "I choose a jigsaw.", picture: "🧩" },
    ],
  },
  {
    id: "picture-21", band: "picture", title: "After the rain", vi: READ,
    lines: [
      { text: "The rain has stopped.", picture: "☔" },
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
      { text: "I ride it on the path.", picture: "🚲" },
      { text: "Ring, ring goes the bell!", picture: "🔔" },
      { text: "I always wear my helmet.", picture: "😊" },
    ],
  },
  {
    id: "picture-23", band: "picture", title: "On the farm", vi: READ,
    lines: [
      { text: "On the farm there are pigs.", picture: "🐷" },
      { text: "The hens lay brown eggs.", picture: "🐔" },
      { text: "The horse eats hay.", picture: "🐴" },
      { text: "The farmer drives a tractor.", picture: "🚜" },
      { text: "The sheep chew the grass.", picture: "🐑" },
    ],
  },
  {
    id: "picture-24", band: "picture", title: "My birthday", vi: READ,
    lines: [
      { text: "Today is my birthday!", picture: "🎂" },
      { text: "I am seven years old.", picture: "🎈" },
      { text: "Look at my chocolate cake.", picture: "🍰" },
      { text: "My friends bring presents.", picture: "🎁" },
      { text: "We sing and clap our hands.", picture: "🎉" },
    ],
  },
  {
    id: "picture-25", band: "picture", title: "Vegetables", vi: READ,
    lines: [
      { text: "Vegetables are good for you.", picture: "🥦" },
      { text: "Carrots help your eyes.", picture: "🥕" },
      { text: "Corn is sweet and yellow.", picture: "🌽" },
      { text: "I like crunchy cucumbers.", picture: "🥒" },
      { text: "Potatoes taste nice too.", picture: "🥔" },
    ],
  },
  {
    id: "picture-26", band: "picture", title: "Treasure hunt", vi: READ,
    lines: [
      { text: "We have a treasure map.", picture: "📜" },
      { text: "Walk past the big tree.", picture: "🌳" },
      { text: "Dig in the soft sand.", picture: "👇" },
      { text: "What is in the box?", picture: "📦" },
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
      { text: "Then the owl rests.", picture: "😴" },
    ],
  },
  {
    id: "picture-28", band: "picture", title: "The weather", vi: READ,
    lines: [
      { text: "Is it sunny or windy?", picture: "⛅" },
      { text: "Is it cold or warm?", picture: "⛄" },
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
      { text: "A bee buzzes past.", picture: "🐝" },
      { text: "A beetle walks on sticks.", picture: "🐞" },
      { text: "A butterfly lands on my hand.", picture: "🦋" },
    ],
  },
  {
    id: "picture-30", band: "picture", title: "Helping at home", vi: READ,
    lines: [
      { text: "I help at home.", picture: "🏠" },
      { text: "I put away my toys.", picture: "🧸" },
      { text: "I wash the cups and plates.", picture: "🧽" },
      { text: "I measure the rice.", picture: "🍚" },
      { text: "My mum says, thank you!", picture: "💛" },
    ],
  },
];
