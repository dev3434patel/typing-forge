/** Original SparowTyping text for class work in English, CC0-1.0. Plain sentences like those in office typing tests. */
const PASSAGES = [
  'The district office has received several requests for a new reading room in the public library. The present room is used from early morning until late evening, and many students have to stand because all the seats are taken. The committee visited the building last week and found that two rooms on the first floor are free. A small repair of the windows and the lights would make them ready for use before the next examination season.',
  'Water is one of the most valuable things in a village, and most families know how to use it with care. In many places people have begun to collect rain from their roofs in large tanks. The water is clean enough for the garden, for washing and for the animals. During the dry months the tanks save a long walk to the river, and the wells have time to fill again.',
  'All members of the staff are requested to submit their travel bills within seven days of their return. Each bill should carry the date of the journey, the name of the place and the purpose of the visit. Original tickets must be attached to the form. Bills that arrive late or without tickets will be sent back, and the payment will then be made only in the following month.',
  'A good typist does not look at the keyboard. The fingers rest on the home keys and return to them after every letter. In the first weeks the speed may even become lower, but this passes quickly. What matters most is a steady rhythm and few mistakes. Ten minutes of careful practice every day bring more progress than two hours of hurried work on a single day of the week.',
  'The bank has opened a new branch near the bus station to serve shopkeepers and farmers of the area. Customers can deposit money, open a savings account and ask for a loan at the same counter. An officer is present every Tuesday to explain the schemes of the government. Older people may use a separate line, so that they do not have to wait for a long time.',
  'Our school planted two hundred young trees along the road last July. Every class looked after one row and gave it water during the summer holidays. Most of the plants have grown well, although a few were damaged by the strong wind in March. The head teacher has now asked each class to put up a small board with the names of the trees and the date on which they were planted.',
  'The railway station was quiet in the afternoon. A few travellers sat under the old clock and read the newspaper, while a boy sold tea from a bright steel kettle. At four the bell rang and the platform filled with people. The train from the coast came in ten minutes late, but nobody complained, because the rain had been heavy and the line had been closed for part of the night.',
  'This is to inform all applicants that the written test will be held on the second Sunday of the month. Candidates should reach the centre one hour before the test begins and must bring their admit card with a photograph. Mobile phones, books and loose papers are not allowed inside the hall. A list of the selected candidates will be placed on the notice board after three weeks.',
  'Small businesses often keep their accounts in a notebook, and that works well as long as the shop is small. When the number of customers grows, it becomes hard to see who has paid and who has not. A simple table on a computer can answer such questions in a moment. The owner only has to enter every sale on the same day and to keep one copy of the file in a safe place.',
  'The museum in the old fort shows tools, coins and cloth from the last four hundred years. Visitors begin on the ground floor, where a large map explains the trade routes of the region. The rooms above are smaller and cooler. A guide speaks about the daily life of soldiers and weavers. Many families spend a whole morning there and then rest in the garden behind the main gate.',
  'Please arrange to send the revised price list to all dealers before the end of this week. The new prices will apply from the first day of next month. Orders that were received before that date must be completed at the old price. If a dealer asks for more time to pay, kindly refer the matter to the head office and do not make any promise by telephone.',
  'Good health depends on simple habits. Fresh food, clean water, enough sleep and a walk in the open air help more than any medicine. Doctors advise people who sit at a desk to stand up once every hour and to look at something far away. The eyes and the back become less tired in this way, and the work after a short break is usually better than the work before it.',
];

/** The same seed gives every learner the same order. */
export function englishPassage(seed: number): string {
  const order = PASSAGES.map((_, index) => index);
  let state = seed >>> 0;
  for (let index = order.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const other = state % (index + 1);
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order.map((index) => PASSAGES[index]).join(' ');
}
