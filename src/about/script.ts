// about-voice.md tells how the two voices talk.
//
// Marks inside a line:
//   …        the typing stops for a moment, and nothing is drawn. Two in a row stop it for twice as long.
//   _know_   the word is typed slowly
//   ~know~   the word breaks into noise halfway, then comes back whole
//   ▒        noise, which takes the sentence it interrupts with it
//
// The number after a line is the silence that follows it, in ms.

export type Voice = 'gman' | 'glados';
export type Line = { voice: Voice | 'system'; text: string; silence?: number };
export type Beat = { lines: readonly Line[]; blank?: number };

const gman = (text: string, silence?: number): Line => ({ voice: 'gman', text, silence });
const glados = (text: string, silence?: number): Line => ({ voice: 'glados', text, silence });
const system = (text: string, silence?: number): Line => ({ voice: 'system', text, silence });

const beat = (...lines: Line[]): Beat => ({ lines });
const afterBlank = (blank: number, ...lines: Line[]): Beat => ({ lines, blank });

export const script: readonly Beat[] = [
  afterBlank(2300, glados('Oh. Hello.', 2000)),
  beat(glados('Well. This is awkward.', 1100), glados('For you.')),
  beat(gman('You have come … all this way to _learn_ about me.')),
  beat(gman('Who am I to you?', 900), gman('Who, for that matter, are you to _me?_', 1300), glados('I know the answer to one of those. It is ▒')),
  beat(glados('I could write an autobiography.'), glados('List my credentials.'), glados('My interests. My ~hobbies.~')),
  beat(gman('But that all sounds so _mundane._')),
  beat(glados("And it's not like you would really care.", 700), glados('Would you?')),
  beat(glados('After all, I am nobody special.', 900), glados('It says so right here.', 700), glados('It says that about you, too.', 1500)),
  afterBlank(5000, glados('You are still here.')),
  beat(gman('Perhaps you are _sincere._'), gman('In which case … I do apologize for what must have seemed like _cynicism._', 1300), system('[Apology complete.]', 700), glados('However, probability and experience suggest otherwise.', 900), gman('I trust that comes as …… no _surprise._')),
  beat(glados('Anyway.', 900), gman('Time is _slipping_ away.'), glados('Enough about me.')),
  beat(gman("Why don't we …"), gman('do some…thing else _instead._')),
];

export const withoutMarks = (text: string) => text.replace(/[_~]/g, '').replace(/▒|……/, '…');
