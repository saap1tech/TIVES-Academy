export const shapes={
 hex:'M12 2 21 7v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',layers:'m3 7 9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5',
 peaks:'M2 19h2l3-9 2 9h2l3-16 2 16h2l2-6 2 6',wave:'M2 13h3c3 0 2-8 5-8s1 14 5 14 2-8 7-8',dots:'M5 6h1M14 4h1M18 11h1M8 13h1M4 20h1M15 19h1',
 sun:'M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 wind:'M3 8h12c4 0 4-6 0-5M2 12h17c4 0 4 6 0 5M5 16h7c3 0 3 6-1 5',battery:'M2 6h17v12H2z M20 10h2v4h-2 M6 10v4m4-4v4m4-4v4',heat:'M5 20c-4-7 5-7 1-14M12 20c-4-7 5-7 1-14M19 20c-4-7 5-7 1-14',
 watch:'m8 6 1-4h6l1 4m0 12-1 4H9l-1-4 M6 7q0-2 2-2h8q2 0 2 2v10q0 2-2 2H8q-2 0-2-2z',bookmark:'M5 3h14v18l-7-4-7 4z',reset:'M4 10a8 8 0 1 1 1 8 M3 4v6h6',orbit:'M2 12c0-6 20-6 20 0s-20 6-20 0 M12 3c-5 0-5 18 0 18s5-18 0-18',
 speaker:'M3 9h4l5-4v14l-5-4H3z M16 8q5 4 0 8m3-11q8 7 0 14',mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3m-4 0h8',arrow:'M5 12h14m-6-6 6 6-6 6'}
export function icon(name){return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+shapes[name]+'"/></svg>'}
