const icons={
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  gift:'M3 9h18v4H3z M5 13v8h14v-8M12 9v12M12 9C12-2 1 4 6 8q1 1 6 1C12-2 23 4 18 8q-1 1-6 1Z',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 5h4M11 19h2',
  list:'M10 5h11M10 12h11M10 19h11M2 4l2 2 3-3M2 11l2 2 3-3M2 18l2 2 3-3',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  edit:'m4 15-1 6 6-1L21 8l-5-5ZM13 6l5 5',
  date:'M3 5h18v16H3z M3 10h18 M8 3v4m8-4v4',
  arrow:'M3 12h18m-6-6 6 6-6 6',
  out:'M13 4h7v7M20 4l-9 9M9 5H4v15h15v-5',
  plus:'M4 12h16 M12 4v16',
  close:'M5 5l14 14M5 19 19 5',
  check:'M4 12l5 5L20 6',
  info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16v-5m0-3v.2',
  user:'M16 7A4 4 0 1 1 8 7a4 4 0 1 1 8 0ZM4 21v-2q0-6 8-6t8 6v2 M19 9h4m-2-2v4'
}
export function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
}
