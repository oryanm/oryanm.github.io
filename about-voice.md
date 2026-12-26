# The voice of the about page

How the G-Man (Half-Life) and GLaDOS (Portal) talk, as a reference for the script that types itself out on `src/pages/about.astro`. The script is in `src/about/script.ts`.

The quotes are short on purpose. The full scripts belong to Valve, and [Sources](#sources) links to the transcripts.

## The two voices at a glance

| | G-Man | GLaDOS |
|---|---|---|
| Speed | Slow. 118 words a minute, about 95 ms a character. | Brisk and even. 149 words a minute, about 75 ms a character. |
| Where the silence falls | Inside the phrase. 15 of 24 silences. | At the punctuation. 31 of 33 silences. |
| Length of a silence | 0.4 s is typical, 0.95 s is the longest. | 0.5 s is typical, 1.3 s is the longest. |
| Words held for 0.9 s or more | 24 of 296 | 1 of 291, and that one is in a countdown |
| Ellipses per 100 words | 3.7 | 0.5 in Portal, 0.9 in Portal 2 |
| Sentence shape | Long and formal, 11 words in the middle case, often with one break before the word that matters | Short. A plain sentence, a full stop, then a shorter one that hurts |
| What he or she hides | Who he works for, and what he wants | That she means it |
| What breaks | His timing | The machine: lines cut off, blanks nobody filled in |
| Attitude to you | You are an asset | You are a disappointment |

In the register this page borrows, both stay in control. Neither one is nervous, and neither one asks for approval. GLaDOS does panic in both games, but only when she is losing.

## The G-Man

His actor, Mike Shapiro, describes "the pauses and the skip-step", and "an implied hitch in his timing" because the G-Man may be "experiencing two or three different moments at once". He isn't hunting for a word. He knows it, and he makes you wait for it.

### Patterns

1. **He breaks the phrase before the word that matters.** The break lands where no speaker would breathe.
   - "Wake up and … smell the ashes."
   - "the importance of … discretion"
   - "I have agreed to abide by certain … restrictions."
   - That word is seldom the last one. In the transcripts, 4 of 31 breaks come before the last word, and half of them have six words or more after them. Six in ten of his sentences have no break at all.
2. **He breaks inside a word.** "extra … ordinary times", "a crow … bar".
3. **He holds words, and fills a silence with a breath.** "Unforeseen" lasts 1.5 s and "repayment" lasts 1.3 s. The game ships his inhale as a sound file of its own.
4. **He starts a sentence and withholds the end.** "I trust it will all make sense to you in the course of … well, I'm really not at liberty to say."
5. **He sounds like a contract.** "I took the liberty of relieving you of your weapons." "I do apologize for what must seem to you an arbitrary imposition." The apology costs him nothing, because the decision is already made.
6. **He points to an authority he won't name.** "my … employers", "They authorize me to nudge things in a particular direction from time to time."
7. **He offers a choice and then takes it away.** "Rather than offer you the illusion of free choice, I will take the liberty of choosing for you."
8. **He says your name and title.** "Mr. Freeman", "Dr. Freeman", "Ms. Vance", "my dear".
9. **He ends the scene.** "This is where I get off." He never waits for an answer.

### What he never does

- Raise his voice. The transcripts have one exclamation mark in all his lines, in "Wisely done Mr. Freeman!"
- Explain a threat. "I'm sure you can imagine that there are worse alternatives."
- Doubt himself.

## GLaDOS

Her writer, Erik Wolpaw, had one big rule: write her as a person, with no robot "oh my nuts and bolts" jokes. The first lines were read by a text-to-speech program, and Ellen McLain then imitated that flat delivery. So the words are human and the delivery isn't.

### Patterns

1. **She adds a short sentence after the full stop.** The first sentence is harmless. The second one turns it.
   - "For science. You monster."
   - "Honestly, it's not deadly at all. To me."
   - "Good. For him."
   - "Congratulations. Not on the test."
2. **She is polite on the way to something awful.** "Thank you for helping us help you help us all." "Cake and grief counseling will be available at the conclusion of the test."
3. **She reads the insult out of a file.** That makes it a fact and not an opinion. "'Shall not be mourned.' That's exactly what it says. Very formal. Very official."
4. **She states, then asks for agreement.** "You're not a good person. You know that, right?" "You don't even care. Do you?" The gap before "Do you?" is 0.5 s.
5. **She knows you are there.** "I know you're there. I can feel you here." "You haven't escaped, you know."
6. **She takes the kindness back.** "I'm kidding. Not about you trapping yourself, though."
7. **She sounds hurt, and makes it your fault.** "the only thing you've managed to break so far is my heart"
8. **She lets you go as an insult.** "You win." "Just go." "It's been fun. Don't come back."

### Her glitches

Most of the glitches are in the first game, and they follow rules.

- **The line dies on the word you needed.** "Most importantly, under no circumstances should you [bzzzpt]". The next line carries on as if nothing happened.
- **A blank nobody filled in.** "You, [Subject Name Here], must be the pride of [Subject Hometown Here]."
- **The speed slips.** One warning slows down, speeds up and turns to noise.
- **A loop, only under stress.** "Caroline... Caroline... Caroline... why do I know this woman?"

## From speech to typing

These values start from the measurements above and were tuned by eye. `src/about/timeline.ts` holds them.

| Effect | Typed as |
|---|---|
| G-Man line | 95 ms a character |
| G-Man break | Stop for 400 ms inside the phrase, or for 800 ms once, before the word that lands hardest. Show no dots. |
| G-Man held word | Type that one word at 170 ms a character |
| GLaDOS line | 75 ms a character, with no variation |
| GLaDOS full stop | 500 ms |
| GLaDOS full stop before the line that hurts | 700 to 1300 ms |
| Glitch that takes the sentence | Cut the line partway, show noise for about 400 ms, then go on to the next line and never mention it |
| Glitch that gives the word back | Break the word halfway with the same noise, then mend it letter by letter over about 700 ms |
| A silence that is an event | Clear the screen, then 5 s with only the cursor. It is longer than any silence measured here, so use it once. |

Use one voice in a line. A line with a G-Man break and a GLaDOS turn has neither.

## How the numbers were made

- **Audio.** 21 G-Man clips from Half-Life 2 and Episode Two, and 20 GLaDOS clips from both Portal games. The speeds leave out the three clips that have only three words. The GLaDOS clips were picked by hand, and many were picked because they have pauses, so her share of silence is overstated.
- **Silences.** `ffmpeg` finds stretches of 0.3 s or more that are 18 dB below the clip's average. A breath counts as sound, so the G-Man's silences are undercounted. One of his 24 comes before the first word.
- **Words.** Whisper large-v3-turbo gives each word a start and an end. A held word can include some of the silence beside it.
- **Ellipses.** Counted in fan transcripts, so they show how listeners wrote the pauses down. The audio is the better evidence.

## Sources

- G-Man lines: [Wikiquote, Half-Life series](https://en.wikiquote.org/wiki/Half-Life)
- G-Man audio: [The Sounds Resource mirror on the Internet Archive](https://archive.org/details/pc-computer-half-life-2-non-playable-characters-miscellaneous-g-man)
- GLaDOS lines and audio: Portal Wiki, [Portal](https://theportalwiki.com/wiki/GLaDOS_voice_lines_(Portal)) and [Portal 2](https://theportalwiki.com/wiki/GLaDOS_voice_lines_(Portal_2))
- Mike Shapiro on the pauses: [PC Gamer interview](https://www.pcgamer.com/the-voice-of-the-g-man-i-know-more-about-him-and-his-story-than-ive-ever-been-able-to-say/) and [PC Gamer on the Half-Life 2 documentary](https://www.pcgamer.com/games/fps/the-actor-behind-half-lifes-g-man-based-his-iconic-halting-delivery-on-the-idea-he-was-experiencing-multiple-timelines-at-once-his-relationship-to-time-is-very-different-than-you-or-i-would-think/)
- Erik Wolpaw on writing GLaDOS: [Game Developer interview](https://www.gamedeveloper.com/business/still-alive-kim-swift-and-erik-wolpaw-talk-portal)
- The text-to-speech origin: [Wikipedia, GLaDOS](https://en.wikipedia.org/wiki/GLaDOS)
