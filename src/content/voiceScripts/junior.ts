// Daily reading scripts, junior band (grades 4-6: Jupiter, SKY 1, Sanrio Grade 6). The
// school's own text: three or four sentences of at most 14 words, 28-40 words in all,
// one sentence a line. Each script mixes the sounds Vietnamese learners find hard (final
// consonants and clusters, TH, SH, ZH, CH and J, V and W, R and L, long and short vowels,
// OY). No names, no book text. scripts/pgtest/voice-scripts.test.mjs checks every script.
import type { DailyScript } from "@/lib/voiceScripts";

export const JUNIOR_SCRIPTS: DailyScript[] = [
  {
    id: "junior-01", band: "junior", title: "A rainy Saturday",
    lines: [
      { text: "On rainy Saturdays, my brother and I usually build things inside." },
      { text: "Last week we made a castle from boxes and an old blanket." },
      { text: "It wobbled when the cat jumped through the window." },
      { text: "We fixed it and laughed." },
    ],
  },
  {
    id: "junior-02", band: "junior", title: "The night sky",
    lines: [
      { text: "Have you ever looked up at the stars on a clear night?" },
      { text: "Thousands of them shine above us, even when we cannot see them." },
      { text: "My grandfather showed me the brightest one, which is really a planet." },
    ],
  },
  {
    id: "junior-03", band: "junior", title: "Making pancakes",
    lines: [
      { text: "On Sundays, my family makes pancakes." },
      { text: "I measure the flour and crack the eggs into a big bowl." },
      { text: "My sister mixes everything with a wooden spoon until it is smooth." },
      { text: "Then we choose jam or fresh fruit." },
    ],
  },
  {
    id: "junior-04", band: "junior", title: "Our new classroom",
    lines: [
      { text: "Our class has moved to a bright new room on the third floor." },
      { text: "The windows face the river, so it is never dark." },
      { text: "There are shelves of books, a soft rug and a big chair for reading." },
    ],
  },
  {
    id: "junior-05", band: "junior", title: "At the market",
    lines: [
      { text: "Every weekend, I visit the market with my grandmother." },
      { text: "The stalls are full of fish, fruit, vegetables and fresh flowers." },
      { text: "She chooses mangoes, and I carry the heavy basket." },
      { text: "The noise and colours always make me smile." },
    ],
  },
  {
    id: "junior-06", band: "junior", title: "My best friend",
    lines: [
      { text: "My best friend lives next door and walks to school with me." },
      { text: "We share jokes, swap books and practise English together." },
      { text: "When I feel worried, she always knows the right thing to say." },
    ],
  },
  {
    id: "junior-07", band: "junior", title: "Planting seeds",
    lines: [
      { text: "Yesterday we planted sunflower seeds in small pots by the window." },
      { text: "Each pot needs water, sunshine and a little patience." },
      { text: "I check mine every morning to measure how tall it has grown." },
    ],
  },
  {
    id: "junior-08", band: "junior", title: "The lost shoe",
    lines: [
      { text: "This morning I could not find my left shoe anywhere." },
      { text: "I searched under the bed, behind the sofa and inside the washing machine." },
      { text: "At last, my little brother laughed and pulled it out of his toy box." },
    ],
  },
  {
    id: "junior-09", band: "junior", title: "In the mountains",
    lines: [
      { text: "Last summer my cousins and I went camping in the mountains." },
      { text: "We slept in a tent and listened to the wind at night." },
      { text: "In the morning, thick clouds rolled over the valley like soft cotton." },
    ],
  },
  {
    id: "junior-10", band: "junior", title: "Our school garden",
    lines: [
      { text: "Our school has a vegetable garden behind the sports hall." },
      { text: "Every Thursday, my class waters the beans and pulls out weeds." },
      { text: "The cabbages grew so large that the cook made soup for everyone." },
    ],
  },
  {
    id: "junior-11", band: "junior", title: "The old clock",
    lines: [
      { text: "In my grandparents' house there is a tall old clock." },
      { text: "It chimes loudly every hour, even in the middle of the night." },
      { text: "Nobody knows exactly how old it is, but it still works perfectly." },
    ],
  },
  {
    id: "junior-12", band: "junior", title: "Learning to swim",
    lines: [
      { text: "When I was younger, I was afraid of deep water." },
      { text: "My swimming teacher showed me how to float and breathe slowly." },
      { text: "Now I can swim three lengths of the pool without stopping." },
      { text: "Next, I want to learn to dive." },
    ],
  },
  {
    id: "junior-13", band: "junior", title: "The library",
    lines: [
      { text: "The library near my home is quiet, bright and full of treasures." },
      { text: "I usually borrow three books a week, mostly about animals or space." },
      { text: "The librarian always helps me choose something new to read." },
    ],
  },
  {
    id: "junior-14", band: "junior", title: "Feeding the ducks",
    lines: [
      { text: "On Sunday afternoons, we take stale bread to the lake to feed the ducks." },
      { text: "They rush towards us, quacking and splashing in the shallow water." },
      { text: "One brave duck even eats from my hand." },
    ],
  },
  {
    id: "junior-15", band: "junior", title: "Music day",
    lines: [
      { text: "Every Friday our class has music with a cheerful young teacher." },
      { text: "She plays the guitar while we sing and clap the rhythm." },
      { text: "Last week I tried the drums, and the noise made everyone laugh." },
    ],
  },
  {
    id: "junior-16", band: "junior", title: "Building a robot",
    lines: [
      { text: "For our science project, we built a small robot from old boxes." },
      { text: "It has bottle tops for eyes and wire arms that move." },
      { text: "When we press the switch, it beeps, flashes and rolls across the desk." },
    ],
  },
  {
    id: "junior-17", band: "junior", title: "A village holiday",
    lines: [
      { text: "Every summer holiday, we visit my grandmother's village in the countryside." },
      { text: "She wakes up early to feed the chickens and water the vegetables." },
      { text: "At night, we usually sit outside and listen to frogs and crickets." },
    ],
  },
  {
    id: "junior-18", band: "junior", title: "A surprise party",
    lines: [
      { text: "Last month we planned a surprise party for our teacher." },
      { text: "We hid balloons, cards and a chocolate cake behind the door." },
      { text: "When she walked in, everyone shouted and she almost cried with joy." },
    ],
  },
  {
    id: "junior-19", band: "junior", title: "Cleaning my room",
    lines: [
      { text: "My room was so messy that I could not see the floor." },
      { text: "I put my clothes in the drawer and my toys in a basket." },
      { text: "Then I swept the carpet and opened the window for fresh air." },
    ],
  },
  {
    id: "junior-20", band: "junior", title: "The kitten",
    lines: [
      { text: "Last winter, a thin grey kitten appeared outside our gate." },
      { text: "It was shivering, so my father wrapped it in a warm towel." },
      { text: "Now it sleeps by the fridge and follows me everywhere." },
    ],
  },
  {
    id: "junior-21", band: "junior", title: "A windy day",
    lines: [
      { text: "The wind was so strong yesterday that the branches were bending." },
      { text: "My little sister held my hand as we walked to the bus stop." },
      { text: "Her yellow hat flew over the fence and landed in a puddle." },
    ],
  },
  {
    id: "junior-22", band: "junior", title: "Healthy habits",
    lines: [
      { text: "To stay healthy, I try to sleep early and drink plenty of water." },
      { text: "I also eat fruit and vegetables at every meal." },
      { text: "After school, I usually play outside instead of watching videos." },
    ],
  },
  {
    id: "junior-23", band: "junior", title: "The wooden bridge",
    lines: [
      { text: "Near our town there is a long wooden bridge over a wide river." },
      { text: "Boats with red and white sails pass slowly underneath it." },
      { text: "On clear evenings, families gather there to watch the sunset." },
    ],
  },
  {
    id: "junior-24", band: "junior", title: "Sharing lunch",
    lines: [
      { text: "Today my friend forgot her lunch box at home." },
      { text: "I shared my rice, chicken and fresh orange slices with her." },
      { text: "She thanked me and said she would bring cookies for both of us tomorrow." },
    ],
  },
  {
    id: "junior-25", band: "junior", title: "At the dentist",
    lines: [
      { text: "I visited the dentist last Tuesday." },
      { text: "She counted my teeth and said they were strong and healthy." },
      { text: "She gave me a sticker, and I promised to brush twice a day." },
    ],
  },
  {
    id: "junior-26", band: "junior", title: "Fireworks",
    lines: [
      { text: "At the end of the year, the whole city watches fireworks over the lake." },
      { text: "Red, green and silver lights burst across the dark sky." },
      { text: "Little children cover their ears, but they cannot stop smiling." },
    ],
  },
  {
    id: "junior-27", band: "junior", title: "The science fair",
    lines: [
      { text: "Our school held a science fair in the main hall last month." },
      { text: "My group showed how plants grow towards the light." },
      { text: "The judges asked us many questions, and we answered every one of them." },
    ],
  },
  {
    id: "junior-28", band: "junior", title: "A long journey",
    lines: [
      { text: "We travelled to the coast by train, which took nearly the whole day." },
      { text: "I watched rice fields, buffalo and tiny villages through the window." },
      { text: "When we finally saw the sea, everyone cheered." },
    ],
  },
  {
    id: "junior-29", band: "junior", title: "My treasure box",
    lines: [
      { text: "Under my bed I keep a small wooden treasure box." },
      { text: "Inside it there are shells, coins, a feather and old photographs." },
      { text: "Each thing reminds me of a happy day with my family." },
    ],
  },
  {
    id: "junior-30", band: "junior", title: "Thank you",
    lines: [
      { text: "Today I want to thank my teacher for her patience and kind words." },
      { text: "She explains new things slowly and never shouts when we make mistakes." },
      { text: "Because of her, I enjoy English much more this year." },
    ],
  },
];
