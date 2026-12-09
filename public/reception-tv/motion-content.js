/* HEC reception display: what the twenty animations say (motion.js plays them).
 *
 * ES5 ONLY (Chromium 38 on the reception TV). Data only, no code.
 *
 * Written for children of 6 to 14 and their parents, in US spelling (the
 * club teaches US Common Core ELA). English is the big line, Vietnamese the
 * smaller one beneath. No emoji and no pictures: every animation is words and
 * shapes, so nothing can be a wrong or misleading picture.
 *
 * The Vietnamese was drafted by the developer (9 Dec 2026). A Vietnamese
 * speaker should read it once; each line can be changed here without
 * touching motion.js. Each list rotates: the TV shows the next item every
 * time an animation comes round, and remembers its place after a reload.
 */
window.HEC_MOTION_CONTENT = {
  // 1. Word of the day (letters drop in): [word, Vietnamese, example, example in Vietnamese]
  words: [
    ["BRAVE", "dũng cảm", "Be brave and speak English!", "Hãy dũng cảm nói tiếng Anh nhé!"],
    ["CURIOUS", "tò mò, ham học hỏi", "Curious children ask great questions.", "Những bạn nhỏ ham học hỏi luôn đặt câu hỏi hay."],
    ["KIND", "tốt bụng", "Be kind to your friends.", "Hãy tốt bụng với bạn bè nhé."],
    ["EXPLORE", "khám phá", "Let's explore a new book today.", "Hôm nay mình cùng khám phá một cuốn sách mới nhé."],
    ["IMAGINE", "tưởng tượng", "Imagine you can fly!", "Hãy tưởng tượng con có thể bay!"],
    ["SHARE", "chia sẻ", "We share our ideas in class.", "Chúng mình chia sẻ ý tưởng trong lớp."],
    ["LISTEN", "lắng nghe", "Listen carefully to your teacher.", "Con hãy lắng nghe thầy cô thật kỹ nhé."],
    ["CREATE", "sáng tạo", "Let's create a story together.", "Mình cùng nhau sáng tác một câu chuyện nhé."],
    ["POLITE", "lịch sự, lễ phép", "Saying please is polite.", "Nói “please” là lịch sự."],
    ["CONFIDENT", "tự tin", "I feel confident when I speak English.", "Con thấy tự tin khi nói tiếng Anh."],
    ["DISCOVER", "khám phá ra", "Every book helps us discover something new.", "Mỗi cuốn sách giúp mình khám phá điều mới."],
    ["HONEST", "trung thực", "An honest friend tells the truth.", "Người bạn trung thực luôn nói thật."],
    ["HELPFUL", "hay giúp đỡ", "Thank you for being so helpful!", "Cảm ơn con đã giúp đỡ nhiệt tình!"],
    ["CAREFUL", "cẩn thận", "Be careful when you cross the road.", "Con nhớ cẩn thận khi qua đường nhé."],
    ["WONDERFUL", "tuyệt vời", "What a wonderful day!", "Thật là một ngày tuyệt vời!"],
    ["GRATEFUL", "biết ơn", "I am grateful for my family.", "Con biết ơn gia đình mình."],
    ["PATIENT", "kiên nhẫn", "Be patient and keep trying.", "Hãy kiên nhẫn và tiếp tục cố gắng nhé."],
    ["LAUGH", "cười", "We laugh a lot in English class.", "Chúng mình cười rất nhiều trong giờ tiếng Anh."],
    ["DREAM", "ước mơ", "Dream big and work hard.", "Hãy ước mơ thật lớn và chăm chỉ nhé."],
    ["FRIENDLY", "thân thiện", "Our class is friendly and fun.", "Lớp mình thân thiện và vui vẻ."],
    ["DELICIOUS", "ngon", "This soup is delicious!", "Món súp này ngon quá!"],
    ["EXCELLENT", "xuất sắc", "Excellent work, everyone!", "Các con làm xuất sắc lắm!"],
    ["QUESTION", "câu hỏi", "Can I ask a question?", "Con hỏi một câu được không ạ?"],
    ["TOGETHER", "cùng nhau", "We learn together.", "Chúng mình cùng nhau học."],
    ["BRIGHT", "sáng, thông minh", "What a bright idea!", "Ý tưởng hay quá!"],
    ["PROUD", "tự hào", "Your family is proud of you.", "Cả nhà tự hào về con."],
    ["STRONG", "mạnh mẽ", "Reading every day makes your mind strong.", "Đọc sách mỗi ngày giúp trí óc con mạnh mẽ."],
    ["GENTLE", "nhẹ nhàng", "Be gentle with the little ones.", "Hãy nhẹ nhàng với các em nhỏ nhé."],
    ["ENJOY", "tận hưởng, thích", "Enjoy your English lesson!", "Chúc con học tiếng Anh thật vui!"],
    ["PRACTICE", "luyện tập", "A little practice every day goes a long way.", "Luyện tập một chút mỗi ngày sẽ tiến bộ rất xa."]
  ],

  // 2. Unscramble: [word, Vietnamese, hint, hint in Vietnamese]. motion.js mixes the letters.
  scrambles: [
    ["TIGER", "con hổ", "an animal", "một con vật"],
    ["APPLE", "quả táo", "a fruit", "một loại quả"],
    ["PENCIL", "bút chì", "in your school bag", "có trong cặp sách"],
    ["RABBIT", "con thỏ", "an animal", "một con vật"],
    ["CLOUD", "đám mây", "up in the sky", "ở trên bầu trời"],
    ["PURPLE", "màu tím", "a color", "một màu sắc"],
    ["BANANA", "quả chuối", "a fruit", "một loại quả"],
    ["TEACHER", "giáo viên", "at school", "ở trường"],
    ["MONKEY", "con khỉ", "an animal", "một con vật"],
    ["FLOWER", "bông hoa", "in the garden", "trong vườn"],
    ["RULER", "thước kẻ", "in your school bag", "có trong cặp sách"],
    ["SMILE", "nụ cười", "on a happy face", "trên khuôn mặt vui"],
    ["MANGO", "quả xoài", "a fruit", "một loại quả"],
    ["RIVER", "dòng sông", "in nature", "trong thiên nhiên"],
    ["ZEBRA", "ngựa vằn", "an animal", "một con vật"],
    ["FRIEND", "bạn bè", "a person", "một người"],
    ["YELLOW", "màu vàng", "a color", "một màu sắc"],
    ["BREAD", "bánh mì", "food", "đồ ăn"],
    ["FOREST", "khu rừng", "in nature", "trong thiên nhiên"],
    ["PANDA", "gấu trúc", "an animal", "một con vật"],
    ["ERASER", "cục tẩy", "in your school bag", "có trong cặp sách"],
    ["PIZZA", "bánh pizza", "food", "đồ ăn"],
    ["ORANGE", "quả cam", "a fruit", "một loại quả"],
    ["SCHOOL", "trường học", "a place", "một nơi chốn"]
  ],

  // 3. Missing letter: [word, index of the missing letter, Vietnamese]
  missing: [
    ["BUTTERFLY", 1, "con bướm"],
    ["ELEPHANT", 2, "con voi"],
    ["CHICKEN", 2, "con gà"],
    ["DOLPHIN", 1, "cá heo"],
    ["GIRAFFE", 1, "hươu cao cổ"],
    ["UMBRELLA", 3, "cái ô"],
    ["BICYCLE", 3, "xe đạp"],
    ["RAINBOW", 2, "cầu vồng"],
    ["KITCHEN", 3, "nhà bếp"],
    ["WINDOW", 4, "cửa sổ"],
    ["SANDWICH", 4, "bánh mì kẹp"],
    ["BIRTHDAY", 2, "sinh nhật"],
    ["MONDAY", 1, "thứ Hai"],
    ["LIBRARY", 4, "thư viện"],
    ["HOMEWORK", 3, "bài tập về nhà"],
    ["PENGUIN", 4, "chim cánh cụt"],
    ["CHOCOLATE", 5, "sô-cô-la"],
    ["PLANET", 3, "hành tinh"],
    ["MUSIC", 3, "âm nhạc"],
    ["TOMATO", 3, "quả cà chua"]
  ],

  // 4. Odd one out: [four words, which one is different (0-3), why, why in Vietnamese]
  odd: [
    [["apple", "banana", "carrot", "grape"], 2, "A carrot is a vegetable. The others are fruits.", "Cà rốt là rau củ. Các từ còn lại là trái cây."],
    [["table", "dog", "cat", "horse"], 0, "A table is furniture. The others are animals.", "Cái bàn là đồ dùng trong nhà. Các từ còn lại là con vật."],
    [["red", "happy", "blue", "green"], 1, "Happy is a feeling. The others are colors.", "“Happy” là cảm xúc. Các từ còn lại là màu sắc."],
    [["Monday", "Friday", "Sunday", "March"], 3, "March is a month. The others are days of the week.", "March là tên một tháng. Các từ còn lại là ngày trong tuần."],
    [["run", "jump", "chair", "swim"], 2, "A chair is a thing. The others are actions.", "“Chair” là đồ vật. Các từ còn lại là hành động."],
    [["blue", "one", "seven", "ten"], 0, "Blue is a color. The others are numbers.", "“Blue” là màu sắc. Các từ còn lại là số đếm."],
    [["eye", "nose", "ear", "shoe"], 3, "You wear a shoe on your foot. The others are on your face.", "Giày để đi ở chân. Các từ còn lại là bộ phận trên khuôn mặt."],
    [["bus", "bread", "car", "train"], 1, "Bread is food. The others take you places.", "Bánh mì là đồ ăn. Các từ còn lại là phương tiện đi lại."],
    [["piano", "guitar", "pillow", "drum"], 2, "A pillow is for sleeping. The others make music.", "Cái gối để ngủ. Các từ còn lại là nhạc cụ."],
    [["river", "summer", "winter", "spring"], 0, "A river is a place. The others are seasons.", "Dòng sông là một nơi chốn. Các từ còn lại là các mùa trong năm."],
    [["teacher", "doctor", "pencil", "farmer"], 2, "A pencil is a thing. The others are jobs.", "Bút chì là đồ vật. Các từ còn lại là nghề nghiệp."],
    [["milk", "sock", "juice", "water"], 1, "You can't drink a sock! The others are drinks.", "Tất thì không uống được! Các từ còn lại là đồ uống."],
    [["big", "small", "tall", "sing"], 3, "Sing is an action. The others tell us about size.", "“Sing” là hành động. Các từ còn lại nói về kích thước."],
    [["cloud", "spoon", "rain", "snow"], 1, "A spoon is for eating. The others are weather.", "Cái thìa dùng để ăn. Các từ còn lại là thời tiết."],
    [["lion", "tiger", "elephant", "shark"], 3, "A shark lives in the sea. The others live on land.", "Cá mập sống dưới biển. Các con còn lại sống trên cạn."]
  ],

  // 5. Say it in English (a card turns over): [Vietnamese, English, sentence, sentence in Vietnamese]
  flips: [
    ["con voi", "elephant", "The elephant has big ears.", "Con voi có đôi tai to."],
    ["cầu vồng", "rainbow", "Look, a rainbow in the sky!", "Nhìn kìa, cầu vồng trên bầu trời!"],
    ["thư viện", "library", "We borrow books from the library.", "Chúng mình mượn sách ở thư viện."],
    ["quả dưa hấu", "watermelon", "Watermelon is sweet and juicy.", "Dưa hấu ngọt và mọng nước."],
    ["con bướm", "butterfly", "The butterfly is beautiful.", "Con bướm thật đẹp."],
    ["bữa sáng", "breakfast", "I eat breakfast at seven.", "Con ăn sáng lúc bảy giờ."],
    ["sinh nhật", "birthday", "Happy birthday to you!", "Chúc mừng sinh nhật bạn!"],
    ["bãi biển", "beach", "We build sandcastles at the beach.", "Chúng mình xây lâu đài cát ở bãi biển."],
    ["máy bay", "airplane", "The airplane flies high.", "Máy bay bay rất cao."],
    ["cá heo", "dolphin", "Dolphins are very smart.", "Cá heo rất thông minh."],
    ["mùa hè", "summer", "Summer is hot in Hanoi.", "Mùa hè ở Hà Nội rất nóng."],
    ["cái ô", "umbrella", "Take an umbrella, it's raining.", "Mang theo ô nhé, trời đang mưa."],
    ["bạn thân", "best friend", "My best friend sits next to me.", "Bạn thân ngồi cạnh con."],
    ["con rùa", "turtle", "The turtle is slow but strong.", "Con rùa chậm nhưng khỏe."],
    ["quả dứa", "pineapple", "A pineapple is sweet and sour.", "Quả dứa vừa ngọt vừa chua."],
    ["trường học", "school", "I walk to school with my mom.", "Con đi bộ đến trường cùng mẹ."],
    ["mặt trăng", "moon", "The moon is bright tonight.", "Tối nay trăng sáng quá."],
    ["nhà khoa học", "scientist", "A scientist asks a lot of questions.", "Nhà khoa học đặt rất nhiều câu hỏi."],
    ["kỳ nghỉ", "vacation", "We go to the beach on vacation.", "Kỳ nghỉ này chúng mình đi biển."],
    ["gấu trúc", "panda", "Pandas love bamboo.", "Gấu trúc rất thích ăn tre."],
    ["ngọn núi", "mountain", "The mountain is very high.", "Ngọn núi rất cao."],
    ["khủng long", "dinosaur", "Dinosaurs lived long ago.", "Khủng long sống từ rất lâu rồi."],
    ["bác sĩ", "doctor", "The doctor helps sick people.", "Bác sĩ chữa bệnh cho mọi người."],
    ["đồng hồ", "clock", "The clock says three o'clock.", "Đồng hồ chỉ ba giờ."],
    ["quả trứng", "egg", "The hen lays an egg.", "Gà mái đẻ một quả trứng."],
    ["con mèo", "cat", "My cat likes to sleep.", "Con mèo nhà con thích ngủ."]
  ],

  // 6. Opposites (a seesaw): [word, its opposite, Vietnamese, Vietnamese]
  opposites: [
    ["BIG", "SMALL", "to", "nhỏ"],
    ["HOT", "COLD", "nóng", "lạnh"],
    ["FAST", "SLOW", "nhanh", "chậm"],
    ["HAPPY", "SAD", "vui", "buồn"],
    ["UP", "DOWN", "lên", "xuống"],
    ["OPEN", "CLOSED", "mở", "đóng"],
    ["DAY", "NIGHT", "ngày", "đêm"],
    ["TALL", "SHORT", "cao", "thấp"],
    ["FULL", "EMPTY", "đầy", "rỗng"],
    ["LOUD", "QUIET", "ồn ào", "yên lặng"],
    ["OLD", "NEW", "cũ", "mới"],
    ["EARLY", "LATE", "sớm", "muộn"],
    ["LIGHT", "DARK", "sáng", "tối"],
    ["PUSH", "PULL", "đẩy", "kéo"],
    ["WET", "DRY", "ướt", "khô"],
    ["HARD", "SOFT", "cứng", "mềm"],
    ["CLEAN", "DIRTY", "sạch", "bẩn"],
    ["IN", "OUT", "vào", "ra"]
  ],

  // 7. Rhyme time: [the ending, four words, one more]
  rhymes: [
    ["at", ["cat", "hat", "bat", "mat"], "rat"],
    ["ake", ["cake", "lake", "snake", "make"], "bake"],
    ["ight", ["night", "light", "right", "bright"], "tonight"],
    ["ing", ["king", "ring", "sing", "wing"], "swing"],
    ["op", ["hop", "mop", "top", "stop"], "shop"],
    ["ell", ["bell", "shell", "well", "tell"], "smell"],
    ["og", ["dog", "frog", "log", "fog"], "jog"],
    ["ain", ["rain", "train", "brain", "chain"], "explain"],
    ["ook", ["book", "look", "cook", "hook"], "took"],
    ["ide", ["ride", "slide", "hide", "side"], "wide"],
    ["ay", ["day", "play", "say", "way"], "stay"],
    ["ar", ["car", "star", "far", "jar"], "guitar"],
    ["ee", ["bee", "tree", "see", "free"], "three"],
    ["ug", ["bug", "hug", "mug", "rug"], "jug"]
  ],

  // 8. Tongue twisters (short ones a child can say)
  twisters: [
    "She sells seashells by the seashore.",
    "A big black bug bit a big black bear.",
    "Peter Piper picked a peck of pickled peppers.",
    "Six slippery snails slid slowly seaward.",
    "Toy boat. Toy boat. Toy boat.",
    "Four fine fresh fish for you.",
    "Green glass globes glow greenly.",
    "I scream, you scream, we all scream for ice cream!",
    "Fuzzy Wuzzy was a bear. Fuzzy Wuzzy had no hair.",
    "Red leather, yellow leather.",
    "How can a clam cram in a clean cream can?",
    "Fred fed Ted bread, and Ted fed Fred bread."
  ],

  // 9. Build a sentence: [the words in order, Vietnamese]
  sentences: [
    [["I", "love", "reading", "books", "with", "my", "friends."], "Con thích đọc sách cùng các bạn."],
    [["We", "speak", "English", "in", "every", "lesson."], "Chúng mình nói tiếng Anh trong mọi buổi học."],
    [["My", "favorite", "color", "is", "blue."], "Màu con thích nhất là màu xanh dương."],
    [["Can", "I", "borrow", "your", "pencil?"], "Mình mượn bút chì của bạn được không?"],
    [["The", "cat", "is", "sleeping", "on", "the", "sofa."], "Con mèo đang ngủ trên ghế sofa."],
    [["I", "brush", "my", "teeth", "every", "morning."], "Con đánh răng mỗi sáng."],
    [["Reading", "every", "day", "makes", "us", "smarter."], "Đọc sách mỗi ngày giúp chúng mình thông minh hơn."],
    [["What", "is", "your", "favorite", "food?"], "Món ăn bạn thích nhất là gì?"],
    [["We", "are", "going", "to", "the", "zoo", "tomorrow."], "Ngày mai chúng mình sẽ đi sở thú."],
    [["I", "can", "ride", "a", "bike."], "Con biết đi xe đạp."],
    [["Birds", "can", "fly", "high", "in", "the", "sky."], "Chim có thể bay cao trên bầu trời."],
    [["Thank", "you", "for", "helping", "me!"], "Cảm ơn bạn đã giúp mình!"],
    [["Let's", "play", "a", "game", "together!"], "Cùng chơi một trò chơi nhé!"],
    [["It", "is", "sunny", "and", "warm", "today."], "Hôm nay trời nắng và ấm áp."],
    [["Please", "close", "the", "door."], "Con đóng cửa lại giúp nhé."]
  ],

  // 10. Talk in English at home: four lines each, [who ("p" parent, "c" child), English, Vietnamese]
  chats: [
    [["p", "How was school today?", "Hôm nay đi học thế nào con?"],
     ["c", "It was great! I spoke English all lesson.", "Vui lắm ạ! Con nói tiếng Anh cả buổi."],
     ["p", "What did you learn?", "Con đã học được gì?"],
     ["c", "I learned five new words!", "Con học được năm từ mới ạ!"]],
    [["p", "Are you hungry?", "Con có đói không?"],
     ["c", "Yes! Can I have some noodles?", "Có ạ! Con ăn mì được không ạ?"],
     ["p", "Of course. Wash your hands first.", "Được chứ. Con rửa tay trước nhé."],
     ["c", "OK! Thank you, Mom.", "Vâng ạ! Con cảm ơn mẹ."]],
    [["c", "Can we go to the park?", "Mình đi công viên được không ạ?"],
     ["p", "After you finish your homework.", "Khi nào con làm xong bài tập nhé."],
     ["c", "I finished it already!", "Con làm xong rồi ạ!"],
     ["p", "Great job! Let's go.", "Giỏi quá! Mình đi thôi."]],
    [["p", "What's your favorite book?", "Cuốn sách con thích nhất là gì?"],
     ["c", "I love stories about animals.", "Con thích truyện về các con vật."],
     ["p", "Can you tell me one?", "Con kể cho ba mẹ nghe một chuyện nhé?"],
     ["c", "Sure! Once upon a time…", "Vâng ạ! Ngày xửa ngày xưa…"]],
    [["p", "Good morning, sweetheart!", "Chào buổi sáng, con yêu!"],
     ["c", "Good morning, Dad!", "Con chào bố ạ!"],
     ["p", "Did you sleep well?", "Con ngủ có ngon không?"],
     ["c", "Yes, I had a happy dream.", "Có ạ, con mơ một giấc mơ vui."]],
    [["c", "Look! I got three stars today.", "Nhìn này! Hôm nay con được ba ngôi sao."],
     ["p", "Wow! What did you do?", "Ồ! Con đã làm gì thế?"],
     ["c", "I answered a hard question.", "Con trả lời được một câu hỏi khó."],
     ["p", "I'm so proud of you!", "Ba mẹ tự hào về con lắm!"]],
    [["p", "What's the weather like?", "Thời tiết hôm nay thế nào con?"],
     ["c", "It's cloudy and a little cold.", "Trời nhiều mây và hơi lạnh ạ."],
     ["p", "Then wear your jacket.", "Vậy con mặc áo khoác vào nhé."],
     ["c", "OK, I will!", "Vâng ạ!"]],
    [["c", "Can you help me read this word?", "Ba mẹ giúp con đọc từ này được không ạ?"],
     ["p", "Sure. Let's read it together.", "Được chứ. Mình cùng đọc nhé."],
     ["c", "Ex-cel-lent. Excellent!", "Ex-cel-lent. Excellent!"],
     ["p", "Excellent reading!", "Con đọc giỏi quá!"]],
    [["p", "Who did you play with today?", "Hôm nay con chơi với ai?"],
     ["c", "I played with my new friend.", "Con chơi với bạn mới ạ."],
     ["p", "What's your friend's name?", "Bạn ấy tên là gì?"],
     ["c", "Her name is Lan. She's very kind.", "Bạn ấy tên là Lan. Bạn ấy tốt bụng lắm."]],
    [["c", "Mom, what's for dinner?", "Mẹ ơi, tối nay ăn gì ạ?"],
     ["p", "Chicken and rice. Can you set the table?", "Cơm gà con ạ. Con dọn bàn giúp mẹ nhé?"],
     ["c", "Yes! I'll get the bowls.", "Vâng! Con đi lấy bát ạ."],
     ["p", "Thank you, my little helper!", "Cảm ơn con nhé, con ngoan quá!"]]
  ],

  // 17. Letter of the day: three words for each letter, [word, Vietnamese]
  alphabet: {
    A: [["apple", "quả táo"], ["ant", "con kiến"], ["astronaut", "phi hành gia"]],
    B: [["book", "quyển sách"], ["bird", "con chim"], ["brave", "dũng cảm"]],
    C: [["cat", "con mèo"], ["cloud", "đám mây"], ["cake", "bánh ngọt"]],
    D: [["dog", "con chó"], ["dance", "nhảy múa"], ["dream", "ước mơ"]],
    E: [["egg", "quả trứng"], ["elephant", "con voi"], ["Earth", "Trái Đất"]],
    F: [["fish", "con cá"], ["flower", "bông hoa"], ["friend", "bạn bè"]],
    G: [["goat", "con dê"], ["garden", "khu vườn"], ["gift", "món quà"]],
    H: [["house", "ngôi nhà"], ["happy", "vui vẻ"], ["hat", "cái mũ"]],
    I: [["island", "hòn đảo"], ["idea", "ý tưởng"], ["insect", "côn trùng"]],
    J: [["juice", "nước ép"], ["jump", "nhảy"], ["jungle", "rừng rậm"]],
    K: [["kite", "con diều"], ["king", "nhà vua"], ["kind", "tốt bụng"]],
    L: [["lion", "sư tử"], ["lemon", "quả chanh"], ["library", "thư viện"]],
    M: [["moon", "mặt trăng"], ["music", "âm nhạc"], ["monkey", "con khỉ"]],
    N: [["nest", "cái tổ"], ["nose", "cái mũi"], ["night", "ban đêm"]],
    O: [["orange", "quả cam"], ["ocean", "đại dương"], ["owl", "con cú"]],
    P: [["pencil", "bút chì"], ["panda", "gấu trúc"], ["planet", "hành tinh"]],
    Q: [["queen", "nữ hoàng"], ["question", "câu hỏi"], ["quiet", "yên lặng"]],
    R: [["rain", "cơn mưa"], ["rabbit", "con thỏ"], ["rocket", "tên lửa"]],
    S: [["sun", "mặt trời"], ["star", "ngôi sao"], ["smile", "nụ cười"]],
    T: [["tree", "cái cây"], ["tiger", "con hổ"], ["teacher", "giáo viên"]],
    U: [["umbrella", "cái ô"], ["uniform", "đồng phục"], ["up", "lên trên"]],
    V: [["violin", "đàn vi-ô-lông"], ["vegetable", "rau củ"], ["visit", "đến thăm"]],
    W: [["water", "nước"], ["window", "cửa sổ"], ["whale", "cá voi"]],
    X: [["xylophone", "đàn phiến gỗ"], ["box", "cái hộp"], ["fox", "con cáo"]],
    Y: [["yellow", "màu vàng"], ["yogurt", "sữa chua"], ["year", "năm"]],
    Z: [["zebra", "ngựa vằn"], ["zoo", "sở thú"], ["zero", "số không"]]
  },

  // 18. English idioms: [idiom, what it means, in Vietnamese, an example, background ("rain" or "")]
  idioms: [
    ["It's raining cats and dogs!", "It's raining very hard.", "Trời mưa rất to.", "Take an umbrella. It's raining cats and dogs!", "rain"],
    ["A piece of cake", "Very easy.", "Rất dễ, dễ như ăn kẹo.", "The spelling test was a piece of cake!", ""],
    ["Break the ice", "Start talking with someone new.", "Bắt chuyện để bớt ngại ngùng.", "Saying hello is a great way to break the ice.", ""],
    ["Hit the books", "Study hard.", "Học bài chăm chỉ.", "I have a test tomorrow, so I need to hit the books.", ""],
    ["Under the weather", "Feeling a little sick.", "Hơi mệt, không được khỏe.", "I'm a bit under the weather today.", "rain"],
    ["Once in a blue moon", "Very, very rarely.", "Rất hiếm khi.", "My cat takes a bath once in a blue moon.", ""],
    ["Practice makes perfect", "The more you practice, the better you get.", "Có công mài sắt, có ngày nên kim.", "Keep reading out loud. Practice makes perfect!", ""],
    ["I'm all ears", "I'm listening carefully.", "Mình đang chăm chú lắng nghe đây.", "Tell me about your day. I'm all ears!", ""],
    ["On cloud nine", "Very, very happy.", "Vui sướng vô cùng.", "She was on cloud nine after the school play.", ""],
    ["Time flies", "Time goes by very quickly.", "Thời gian trôi nhanh quá.", "Time flies when you're having fun!", ""],
    ["Keep your chin up", "Stay positive.", "Đừng nản lòng, vui lên nào.", "Keep your chin up. You can do it next time!", ""],
    ["In the same boat", "In the same situation.", "Cùng chung hoàn cảnh.", "We're all new here. We're in the same boat.", ""]
  ],

  // 19. Did you know? [fact, the thing to show big, Vietnamese]
  facts: [
    ["“The quick brown fox jumps over the lazy dog” uses every letter from A to Z.", "A–Z", "Câu “The quick brown fox jumps over the lazy dog” có đủ mọi chữ cái từ A đến Z."],
    ["E is the most common letter in English.", "E", "E là chữ cái xuất hiện nhiều nhất trong tiếng Anh."],
    ["English has 26 letters but about 44 sounds.", "44", "Tiếng Anh có 26 chữ cái nhưng có khoảng 44 âm."],
    ["“Alphabet” comes from alpha and beta, the first two Greek letters.", "alpha + beta", "Từ “alphabet” bắt nguồn từ alpha và beta, hai chữ cái đầu tiên của tiếng Hy Lạp."],
    ["The dot on top of i and j is called a tittle.", "tittle", "Dấu chấm trên chữ i và chữ j có tên là “tittle”."],
    ["“Queue” sounds the same without its last four letters: Q!", "Q", "Bỏ bốn chữ cuối, “queue” vẫn đọc y như cũ: Q!"],
    ["“Bookkeeper” has three double letters in a row: oo, kk, ee.", "oo kk ee", "“Bookkeeper” có ba cặp chữ đôi liền nhau: oo, kk, ee."],
    ["“Rhythm” has no a, e, i, o or u.", "rhythm", "Từ “rhythm” không có chữ a, e, i, o hay u nào."],
    ["“Level”, “noon” and “racecar” read the same backwards.", "level", "“Level”, “noon” và “racecar” đọc ngược vẫn y như vậy."],
    ["More than a billion people around the world speak English.", "1 billion+", "Hơn một tỷ người trên thế giới nói tiếng Anh."],
    ["In English, the letter Q is almost always followed by U.", "QU", "Trong tiếng Anh, chữ Q gần như luôn đi cùng chữ U."],
    ["The longest word in major English dictionaries has 45 letters. It's a lung disease!", "45", "Từ dài nhất trong các từ điển tiếng Anh lớn có 45 chữ cái. Đó là tên một bệnh về phổi!"]
  ],

  // 20. Say hello with Pip: three lines each, [English, Vietnamese]. "{hello}" is good morning / afternoon / evening, by the clock.
  pip: [
    [["{hello}!", "{hello_vi}!"], ["How are you today?", "Hôm nay bạn thế nào?"], ["I'm great, thank you! And you?", "Mình khỏe lắm, cảm ơn bạn! Còn bạn thì sao?"]],
    [["Hello! I'm Pip.", "Xin chào! Mình là Pip."], ["What's your name?", "Bạn tên là gì?"], ["Nice to meet you!", "Rất vui được gặp bạn!"]],
    [["{hello}!", "{hello_vi}!"], ["How old are you?", "Bạn bao nhiêu tuổi?"], ["I'm seven. How about you?", "Mình bảy tuổi. Còn bạn?"]],
    [["Hi there!", "Chào bạn!"], ["What's your favorite color?", "Bạn thích màu gì nhất?"], ["Mine is green, like my scarf!", "Mình thích màu xanh lá, giống chiếc khăn của mình!"]],
    [["{hello}!", "{hello_vi}!"], ["Are you ready for class?", "Bạn sẵn sàng vào lớp chưa?"], ["Let's speak English together!", "Cùng nói tiếng Anh nào!"]],
    [["Did you have fun today?", "Hôm nay bạn học vui không?"], ["See you next lesson!", "Hẹn gặp bạn buổi học sau nhé!"], ["Goodbye!", "Tạm biệt!"]]
  ]
};
