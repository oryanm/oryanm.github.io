// The links page's shelves, in the order the page shows them.

export type Link = Readonly<{
  name: string;
  href: string;
  emoji?: string;
  // Other places that serve the same purpose, shown as small chips under the link.
  alts?: readonly string[];
}>;

// A shelf with a `group` is one of several under that heading.
export type Shelf = Readonly<{ title: string; group?: string; links: readonly Link[] }>;

export const shelves: readonly Shelf[] = [
  {
    title: 'Interesting',
    links: [
      { emoji: '🙀', name: 'Fraidycat', href: 'https://fraidyc.at/s/' },
      { emoji: '🌞', name: 'NewsBlur', href: 'https://newsblur.com/' },
      { emoji: '🦔', name: 'ZeroHedge', href: 'https://www.zerohedge.com/' },
      { emoji: '🔫', name: 'Revolver', href: 'https://www.revolver.news/' },
      { emoji: '👨‍💻', name: 'Hacker News', href: 'https://news.ycombinator.com/' },
    ],
  },
  {
    title: 'Research',
    group: 'Useful',
    links: [
      { emoji: '🔎', name: 'Archive', href: 'https://archive.md/' },
      { emoji: '🪄', name: 'WikiWand', href: 'https://www.wikiwand.com/' },
      { emoji: '📑', name: 'Sci-Hub', href: 'https://sci-hub.tw/' },
      { emoji: '💸', name: 'Paywall Sidestepper', href: 'https://12ft.io/' },
      { emoji: '📕', name: 'Thesaurus', href: 'https://thesaurus.com/' },
      { emoji: '📓', name: 'Morfix', href: 'https://www.morfix.co.il/' },
      { emoji: '📈', name: 'n-gram', href: 'https://books.google.com/ngrams//' },
      { emoji: '📹', name: 'YouTube Subtitle Search', href: 'https://filmot.com/' },
      { emoji: '📚', name: 'Project Gutenberg', href: 'https://gutenberg.org/', alts: ['https://en.wikisource.org/wiki/Main_Page/', 'https://libgen.lc//', 'http://zlibrary24tuxziyiyfr7zd46ytefdqbqd2axkmxm4o5374ptpc52fad.onion/', 'https://annas-archive.org'] },
    ],
  },
  {
    title: 'Art',
    group: 'Useful',
    links: [
      { emoji: '😃', name: 'Emojis', href: 'https://looks.wtf/' },
      { emoji: '🖼', name: 'Gif Search', href: 'https://gifcities.org/' },
      { emoji: '🎨', name: 'Art Search', href: 'https://artvee.com/' },
      { emoji: '🎹', name: 'Every Noise', href: 'https://everynoise.com/' },
      { emoji: '🖍', name: 'Paint', href: 'https://kleki.com/', alts: ['http://jspaint.app/'] },
      { emoji: '🌈', name: 'Color Wheel', href: 'https://paletton.com/', alts: ['https://color.adobe.com/create/color-wheel'] },
      { emoji: '🖌', name: 'Color Lovers', href: 'https://www.colourlovers.com/' },
      { emoji: '🗺', name: 'Map Archive', href: 'https://www.davidrumsey.com/' },
    ],
  },
  {
    title: 'Gardening',
    group: 'Useful',
    links: [
      { emoji: '🌱', name: 'Plant Finder', href: 'https://pfaf.org/user/Default.aspx' },
      { emoji: '🌳', name: 'Paul Gautschi', href: 'https://www.backtoedenfilm.com/contact-paul-gautschi.html#/' },
      { emoji: '🌲', name: 'Charles Bello', href: 'https://www.youtube.com/watch?v=2qcsWajivnI/' },
    ],
  },
  {
    title: 'Misc',
    group: 'Useful',
    links: [
      { emoji: '🐦', name: 'Nitter', href: 'https://nitter.net/' },
      { emoji: '🌐', name: 'Old Web Search', href: 'https://wiby.me/' },
      { emoji: '☦️', name: 'Orthodox Prayer', href: 'https://orthodoxprayer.org/' },
      { emoji: '☦️', name: 'English Septuagint', href: 'https://ccat.sas.upenn.edu/nets/edition/' },
      { emoji: '☦️', name: 'Hebrew Bible', href: 'https://mgketer.org' },
      { emoji: '🍆', name: 'EasyPeasy', href: 'https://easypeasymethod.org/' },
      { emoji: '👓', name: 'End Myopia', href: 'https://endmyopia.org/' },
      { emoji: '⌨️', name: 'Typing', href: 'https://www.keybr.com//' },
    ],
  },
  {
    title: 'Articles',
    links: [
      { name: 'Java Fluent API', href: 'https://blog.jooq.org/the-java-fluent-api-designer-crash-course/' },
      { name: 'Pool Sizing', href: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing' },
      { name: 'Arrays of Wisdom', href: 'https://shipilev.net/blog/2016/arrays-wisdom-ancients/' },
      { name: 'Dijkstra Archive', href: 'https://www.cs.utexas.edu/users/EWD/welcome.html' },
      { name: 'Rediscovering the Small Web', href: 'https://neustadt.fr/essays/the-small-web/#first-webpages' },
      { name: 'A Website', href: 'https://motherfuckingwebsite.com/', alts: ['http://bettermotherfuckingwebsite.com/', 'https://thebestmotherfucking.website/', 'https://perfectmotherfuckingwebsite.com/'] },
      { name: 'Why the Future Doesn\'t Need Us', href: 'https://www.wired.com/2000/04/joy-2/' },
      { name: 'Sean Fleming Anti Tech', href: 'https://www.tandfonline.com/doi/full/10.1080/13569317.2021.1921940' },
    ],
  },
];
