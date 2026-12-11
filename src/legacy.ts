export const moved = {
  '/prog/': '/blog/timeline/',
  '/2016/09/10/for-loops.html': '/blog/for-loops/',
  '/2016/09/13/kotlin.html': '/blog/kotlin/',
  '/2019/01/14/java-11.html': '/blog/java-11/',
  '/2019/03/02/jlink.html': '/blog/jlink/',
  '/2020/09/08/sexual-revolutionary.html': '/blog/sexual-revolutionary/',
  '/links.html': '/links/',
  '/beta/porn.html': '/beta/porn/',
} as const satisfies Record<`/${string}`, `/${string}/`>;
