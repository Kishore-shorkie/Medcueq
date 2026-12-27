"use client";

export function HospitalHeroIllustration({
  label = "Apollo Hospitals",
}: {
  label?: string;
} = {}) {
  return (
    <svg
      viewBox="0 0 185 135"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-[126px] w-[172px] select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wallLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fbfd" />
          <stop offset="100%" stopColor="#dbe6ef" />
        </linearGradient>
        <linearGradient id="wallSide" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#cbd8e4" />
          <stop offset="100%" stopColor="#e6eff6" />
        </linearGradient>
        <linearGradient id="glassPane" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5aa0d6" />
          <stop offset="55%" stopColor="#3574b4" />
          <stop offset="100%" stopColor="#77b8e5" />
        </linearGradient>
        <linearGradient id="treeGreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#65b95b" />
          <stop offset="100%" stopColor="#2f7d3a" />
        </linearGradient>
      </defs>

      {/* Far-right wing */}
      <path d="M126 42L166 54V128H126V42Z" fill="#dce7f0" />
      <path d="M132 58L158 64V118H132V58Z" fill="url(#glassPane)" opacity="0.55" />

      {/* Left angled wing */}
      <path d="M0 32L52 14V128H0V32Z" fill="url(#wallSide)" />
      <path d="M6 42L44 28V116H6V42Z" fill="url(#glassPane)" opacity="0.78" />
      {/* Left wing mullions */}
      <g stroke="#dce8f2" strokeWidth="1.2" opacity="0.85">
        <line x1="18" y1="37" x2="18" y2="116" />
        <line x1="31" y1="32" x2="31" y2="116" />
        <line x1="6" y1="60" x2="44" y2="48" />
        <line x1="6" y1="78" x2="44" y2="68" />
        <line x1="6" y1="96" x2="44" y2="88" />
      </g>

      {/* Main central facade */}
      <path d="M52 14L142 38V128H52V14Z" fill="url(#wallLight)" />
      {/* Top parapet */}
      <path d="M52 14L142 38V48L52 25V14Z" fill="#eef4f9" />
      {/* Signage text */}
      <text
        x="62"
        y="31"
        fill="#1e4b85"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
        transform="rotate(14.5 62 31)"
      >
        {label}
      </text>

      {/* Main blue glass curtain wall */}
      <path d="M60 36L134 54V118H60V36Z" fill="url(#glassPane)" />
      <g stroke="#e7f1f8" strokeWidth="1.4" opacity="0.9">
        <line x1="75" y1="40" x2="75" y2="118" />
        <line x1="90" y1="43" x2="90" y2="118" />
        <line x1="105" y1="47" x2="105" y2="118" />
        <line x1="120" y1="51" x2="120" y2="118" />
        <line x1="60" y1="56" x2="134" y2="71" />
        <line x1="60" y1="74" x2="134" y2="87" />
        <line x1="60" y1="92" x2="134" y2="103" />
      </g>

      {/* Entrance portico */}
      <path d="M88 76L114 82V128H88V76Z" fill="#f1f6fa" />
      <path d="M93 84L109 88V128H93V84Z" fill="#3a72aa" opacity="0.8" />

      {/* Lush green tree at bottom-left */}
      <path d="M22 108V128" stroke="#5a4332" strokeWidth="4" strokeLinecap="round" />
      <circle cx="14" cy="100" r="18" fill="url(#treeGreen)" />
      <circle cx="32" cy="96" r="20" fill="#469e4d" />
      <circle cx="22" cy="82" r="17" fill="#6bc361" />
      <circle cx="42" cy="110" r="14" fill="#35883e" />
      <circle cx="8" cy="114" r="13" fill="#2f7d3a" />
    </svg>
  );
}

export function TokenStarBadge() {
  return (
    <svg
      width="68"
      height="44"
      viewBox="0 0 68 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Burst lines */}
      <g stroke="#56b8aa" strokeWidth="2.2" strokeLinecap="round">
        <line x1="6" y1="16" x2="13" y2="19" />
        <line x1="4" y1="25" x2="11" y2="25" />
        <line x1="7" y1="34" x2="13" y2="31" />
        <line x1="62" y1="14" x2="55" y2="17" />
        <line x1="64" y1="23" x2="57" y2="23" />
        <line x1="61" y1="32" x2="55" y2="29" />
      </g>

      {/* Tilted Ticket */}
      <g transform="translate(17 5) rotate(-6)">
        <rect
          x="1"
          y="1"
          width="34"
          height="26"
          rx="5"
          fill="#d9f3ec"
          stroke="#2d7ea8"
          strokeWidth="2"
        />
        <circle cx="18" cy="14" r="7" fill="#3478c8" />
        <path
          d="M18 9.6l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4L18 9.6Z"
          fill="#ffffff"
        />
      </g>
    </svg>
  );
}
