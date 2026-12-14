export default function DocuMindLogo({ size = 34 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Document body */}
      <path
        d="M12 8C12 5.79086 13.7909 4 16 4H29L38 13V38C38 40.2091 36.2091 42 34 42H16C13.7909 42 12 40.2091 12 38V8Z"
        stroke="white"
        strokeWidth="2.8"
        strokeLinejoin="round"
        fill="rgba(255,255,255,0.12)"
      />
      {/* Folded corner */}
      <path
        d="M29 4V11C29 12.1046 29.8954 13 31 13H38"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* AI Neural Spark / Mind */}
      <path
        d="M25 18L26.8 22.7L31.5 24.5L26.8 26.3L25 31L23.2 26.3L18.5 24.5L23.2 22.7L25 18Z"
        fill="white"
      />
      {/* Neural nodes */}
      <circle cx="18.5" cy="34.5" r="2" fill="white" fillOpacity="0.9" />
      <circle cx="25" cy="35.5" r="1.6" fill="white" fillOpacity="0.8" />
      <circle cx="31.5" cy="34.5" r="2" fill="white" fillOpacity="0.9" />
      <path
        d="M20.5 34.5L23.4 35.3M26.6 35.3L29.5 34.5"
        stroke="white"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  );
}
