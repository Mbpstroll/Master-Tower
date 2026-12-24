// Goblin da placa do nome (desenho nosso, feito na maquete). Usa a cor da moldura.
const Goblin = () => (
  <svg className="dnd-goblin" viewBox="0 0 110 98" aria-hidden="true">
    <g fill="var(--line)">
      <path d="M22 98C24 86 36 80 56 80C76 80 88 86 90 98Z" />
      <path d="M24 89H7V83H3V87L-46 87L-62 92L-46 96L3 96V98H7V94H24Z" />
      <path d="M56 14C72 14 82 23 84 36L104 22C103 31 101 36 97 41L91 40L94 46C91 50 87 53 82 54C80 70 70 86 56 88C42 86 32 70 30 54C18 53 9 42 8 22L28 36C30 23 40 14 56 14Z" stroke="var(--card)" strokeWidth="1.6" strokeLinejoin="round" />
    </g>
    <circle cx="14" cy="48" r="3.6" fill="none" stroke="var(--line)" strokeWidth="1.6" />
    <path d="M25 39L14 31C16 39 20 44 26 47ZM87 39L98 31C96 35 92 37 87 45ZM36 39L52 46C50 53 40 53 36 39ZM76 39L60 46C62 53 72 53 76 39ZM38 62C44 72 50 73 56 73C62 73 68 72 74 62C70 80 62 82 56 82C50 82 42 80 38 62Z" fill="var(--card)" />
    <path d="M50 71.5L45 69.5L46.5 76.5ZM62 71.5L67 69.5L65.5 76.5ZM55 82.5L52.5 76.5L50 82ZM57 82.5L59.5 76.5L62 82Z" fill="var(--line)" />
    <circle cx="46" cy="46.5" r="1.8" fill="var(--line)" /><circle cx="66" cy="46.5" r="1.8" fill="var(--line)" />
    <rect x="10" y="84" width="16" height="14" rx="5" fill="var(--line)" stroke="var(--card)" strokeWidth="1.6" /><rect x="79" y="85" width="17" height="13" rx="5" fill="var(--line)" stroke="var(--card)" strokeWidth="1.6" />
    <g fill="none" stroke="var(--card)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-1 91.5H-46M15.5 88V95M20.5 88V95M85 89V95M90.5 89V95" />
      <path d="M53 48C52 54 47 58 49 62C51 65 54 63 56 66C58 63 61 65 63 62C65 58 60 54 59 48M48 27q8 3 16 0M50 33q6 2 12 0" strokeWidth="1.6" />
    </g>
  </svg>
)
export default Goblin
