export const ink='#20192d'
export function svg(content,box='0 0 120 120',w=4){
 return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="'+box+'" stroke="'+ink+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round" fill="none">'+content+'</svg>'
}
const icons={
 play:'M6 4L20 12L6 20Z',next:'M4 12H20M13 5L20 12L13 19',back:'M20 12H4M11 5L4 12L11 19',
 close:'M5 5L19 19M5 19L19 5',question:'M9 9A3 3 0 1 1 13 12Q12 12.5 12 14M12 17H12.01M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12',
 sound:'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 5Q26 12 19 19',mute:'M3 9H7L12 5V19L7 15H3ZM16 10L21 15M21 10L16 15',
 mic:'M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 10A7 7 0 0 0 19 10M12 17V22M9 22H15',
 clock:'M21 13A9 9 0 1 1 3 13A9 9 0 1 1 21 13M12 8V13L15 15M10 1H14',
 share:'M12 15V3M7 8L12 3L17 8M5 12H3V21H21V12H19',
 skip:'M5 5L16 12L5 19ZM19 5V19',again:'M4 10A8 8 0 1 1 5 17M4 4V10H10',
 trophy:'M6 3H18V8C18 18 6 18 6 8ZM6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 16V21M8 21H16',
 camera:'M2 5H16V19H2ZM16 10L22 6V18L16 14',save:'M12 3V16M6 10L12 16L18 10M4 17V21H20V17',
 check:'M4 12L10 18L21 6',sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6 6M18 18L19 19M5 19L6 18M18 6L19 5',
 keys:'M2 5H22V19H2ZM6 9H6.1M10 9H10.1M14 9H14.1M18 9H18.1M8 15H16',
 grid:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z'
}
export const i=n=>svg('<path d="'+icons[n]+'" '+(n=='play'?'fill="currentColor"':'')+'/>','0 0 24 24',2.3)
export const crown=svg('<path fill="#ffde35" d="M15 72L5 18L36 43L59 6L83 43L115 18L105 72Z"/><path fill="#ffb625" d="M12 65H108V80H12Z"/>','0 0 120 85',6)
export function bear(c='#fff5de',m=0){
 return svg(`<g fill="${c}"><circle cx="27" cy="34" r="19"/><circle cx="93" cy="34" r="19"/><path d="M16 59C25 12 95 12 104 59Q126 108 60 108Q-6 108 16 59Z"/></g><ellipse fill="#fff1d8" stroke="none" cx="60" cy="83" rx="25" ry="18"/><path fill="${ink}" d="M52 74Q60 68 68 74Q60 87 52 74"/>${m%2?'<path d="M31 55L45 61L31 64M89 55L75 61L89 64"/>':'<path d="M40 56V62M80 56V62" stroke-width="8"/>'}<path d="M49 85Q60 ${m>1?105:94} 71 85" fill="${m>1?ink:'none'}"/><path d="M24 75L32 75M88 75H96" stroke="#ff896f" stroke-width="6"/>`,'0 0 120 120',6)
}
export const colors=['#ff9576','#91e6bf','#ffd85b','#a2d5ff','#ffafd7','#c7abff']
