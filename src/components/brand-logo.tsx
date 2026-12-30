import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
}

/**
 * Unified `DFLUID ARCADE` geometric wordmark.
 * - Left: original company `DFLUID` SVG paths (0..1163 x 0..262) in `fill-foreground`.
 * - Right: custom squircle-geometric `ARCADE` letterforms engineered to match `DFLUID`'s
 *   exact 262-unit cap height, squared-rounded corners, and flat cuts in `fill-primary`.
 */
export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap select-none", className)}>
      <svg
        className="block h-[18px] w-auto shrink-0 sm:h-[21px] md:h-[22px]"
        viewBox="0 0 2654 262"
        aria-hidden="true"
      >
        {/* DFLUID — original company vector wordmark */}
        <g className="fill-foreground" transform="translate(-842.459,-1907.41)">
          <g transform="matrix(10.9062,0,0,9.72444,-9785.06,-17186.3)">
            <path d="M985.741,1990.38C992.291,1990.38 995.491,1987.18 995.491,1980.84L995.491,1973.02C995.491,1966.67 992.341,1963.47 985.991,1963.47L974.446,1963.47L974.446,1990.38L985.741,1990.38ZM989.291,1980.79C989.291,1982.99 988.191,1984.09 985.941,1984.09L980.596,1984.09L980.596,1969.77L985.991,1969.77C988.191,1969.77 989.291,1970.82 989.291,1973.02L989.291,1980.79Z" />
          </g>
          <g transform="matrix(10.9062,0,0,9.72444,-9789.66,-17186.3)">
            <path d="M1005.64,1990.38L1005.64,1977.87L1005.64,1978.01L1005.64,1969.77L1011.08,1969.77L1011.08,1963.47L999.441,1963.47L999.441,1990.38L1005.64,1990.38Z" />
          </g>
          <g transform="matrix(10.9062,0,0,9.72444,-9859.22,-17186.3)">
            <path d="M1032.96,1990.38L1032.96,1984.09L1027.14,1984.09L1027.14,1963.47L1020.99,1963.47L1020.99,1990.38L1032.96,1990.38Z" />
          </g>
          <g transform="matrix(10.9062,0,0,9.72444,-9857.88,-17186.3)">
            <path d="M1047.5,1990.38C1053.75,1990.38 1056.9,1987.29 1056.9,1981.18L1056.9,1963.47L1050.7,1963.47L1050.7,1981.13C1050.7,1983.09 1049.65,1984.09 1047.7,1984.09L1044.86,1984.09C1042.91,1984.09 1041.86,1983.09 1041.86,1981.13L1041.86,1963.47L1035.66,1963.47L1035.66,1981.18C1035.66,1987.29 1038.81,1990.38 1045.06,1990.38L1047.5,1990.38Z" />
          </g>
          <g transform="matrix(10.9062,0,0,9.72444,-9877.84,-17186.3)">
            <path d="M1062.26,1969.83L1062.26,1963.47L1068.46,1963.47L1068.46,1969.83L1062.26,1969.83ZM1068.46,1973.79L1068.46,1990.38L1062.26,1990.38L1062.26,1973.79L1068.46,1973.79Z" />
          </g>
          <g transform="matrix(10.9062,0,0,9.72444,-9887.89,-17186.3)">
            <path d="M1072.91,1969.78L1072.91,1963.47L1080.92,1963.47C1087.27,1963.47 1090.42,1966.67 1090.42,1973.02L1090.42,1980.84C1090.42,1987.18 1087.22,1990.38 1080.67,1990.38L1072.91,1990.38L1072.91,1984.09L1079.21,1984.09L1079.21,1984.09L1080.87,1984.09C1083.12,1984.09 1084.22,1982.99 1084.22,1980.79L1084.22,1973.02C1084.22,1970.82 1083.12,1969.77 1080.92,1969.77L1079.06,1969.77L1079.06,1969.78L1072.91,1969.78Z" />
          </g>
        </g>

        {/* ARCADE — matching squircle-geometric letterforms */}
        <g className="fill-primary" transform="translate(1278,0)">
          {/* A (x: 0..218) */}
          <path
            fillRule="evenodd"
            d="M78,0H140L218,262H162L149,212H69L56,262H0ZM109,64L82,166H136Z"
          />

          {/* R (x: 246..450) */}
          <path
            transform="translate(246,0)"
            fillRule="evenodd"
            d="M0,0H136C182,0 204,22 204,68V92C204,124 192,143 167,150C192,158 204,177 204,208V262H150V206C150,182 140,172 116,172H54V262H0ZM54,48V124H128C144,124 150,118 150,102V70C150,54 144,48 128,48Z"
          />

          {/* C (x: 484..680) */}
          <path
            transform="translate(484,0)"
            d="M196,0H74C24,0 0,24 0,74V188C0,238 24,262 74,262H196V214H78C62,214 54,206 54,190V72C54,56 62,48 78,48H196Z"
          />

          {/* A (x: 702..920) */}
          <path
            transform="translate(702,0)"
            fillRule="evenodd"
            d="M78,0H140L218,262H162L149,212H69L56,262H0ZM109,64L82,166H136Z"
          />

          {/* D (x: 948..1156) */}
          <path
            transform="translate(948,0)"
            fillRule="evenodd"
            d="M0,0H134C184,0 208,24 208,74V188C208,238 184,262 134,262H0ZM54,48V214H130C146,214 154,206 154,190V72C154,56 146,48 130,48Z"
          />

          {/* E (x: 1190..1376) */}
          <path
            transform="translate(1190,0)"
            d="M0,0H186V48H54V107H168V155H54V214H186V262H0Z"
          />
        </g>
      </svg>
      <span className="sr-only">DFLUID ARCADE</span>
    </span>
  );
}
