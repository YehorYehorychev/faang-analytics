export function FeatureArt({ kind }: { kind: number }) {
  return (
    <svg
      className="featureArt"
      viewBox="0 0 172 122"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={"mesh" + kind}
          width="13"
          height="13"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 13V0H13" stroke="#636572" strokeWidth=".55" />
        </pattern>
        <linearGradient id={"fade" + kind}>
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".56" stopColor="white" />
        </linearGradient>
        <mask id={"mask" + kind}>
          <rect width="172" height="122" fill={"url(#fade" + kind + ")"} />
        </mask>
        <linearGradient id={"shade" + kind} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#e72b2a" stopOpacity=".46" />
          <stop offset="1" stopColor="#e72b2a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g mask={"url(#mask" + kind + ")"}>
        <path
          d="M0 0H172V122H0Z"
          fill={"url(#mesh" + kind + ")"}
          opacity=".58"
        />
        {kind === 0 ? (
          <>
            <path
              d="M0 94 34 71 58 78 88 51 109 63 144 30 180 41V122H0Z"
              fill="url(#shade0)"
            />
            <path
              d="M0 94 34 71 58 78 88 51 109 63 144 30 180 41"
              stroke="#ff4545"
              strokeWidth="2"
            />
            <path d="M144 0V122" stroke="#ef4242" strokeDasharray="3 4" />
            {[
              [58, 78],
              [88, 51],
              [109, 63],
              [144, 30],
            ].map(([cx, cy]) => (
              <circle
                key={cx}
                cx={cx}
                cy={cy}
                r="3"
                fill="#fa3737"
                stroke="#ff9999"
              />
            ))}
          </>
        ) : kind === 1 ? (
          <g transform="translate(105 37) scale(1 .53) rotate(-45)">
            <g strokeLinejoin="round">
              {[50, 24, 0].map((dy, i) => (
                <g
                  key={dy}
                  transform={`translate(-${dy * 0.707} ${dy * 0.707})`}
                >
                  <rect
                    x="-49"
                    y="-49"
                    width="98"
                    height="98"
                    fill={i === 2 ? "#36171c" : "#17151b"}
                    stroke={i === 2 ? "#ff4448" : "#953139"}
                    strokeWidth="1.6"
                  />
                  <path
                    d="M-47 -5H-25V-28H-3V-49M-13 -49V-38H-37V-28H-47M-14 -28V-14H5V-29H29V-48M49 -3H32V-13H19V-1H-27V21H-48M-9 -1V15H-17V36H-34V49M-3 49V26H7V9H19V40H30V26H48M32 0V13H48"
                    stroke={i === 2 ? "#fd514f" : "#943137"}
                    strokeWidth="2.4"
                  />
                  <path
                    d="M-43 1h12v13H-43Z M37 -38H46V-25H37Z"
                    fill="#ee3535"
                  />
                </g>
              ))}
            </g>
          </g>
        ) : (
          <>
            {[0, 1, 2, 3, 4].map((d) => (
              <g key={d} transform={`translate(0 ${26 + 16 * d})`}>
                <path
                  d={`M${[44, 27, 59, 12, 42][d]} 0H96L93 8H${[41, 24, 56, 9, 39][d]}Z`}
                  fill="#fa383b"
                />
                <path
                  d={`M102 0H${[150, 139, 169, 134, 160][d]}l-3 8H99Z`}
                  fill="#868990"
                />
              </g>
            ))}
          </>
        )}
      </g>
    </svg>
  );
}
