import { memo, useId } from 'react'
import './ieumi-figure.css'

// The drawing stays mounted while the enclosing mascot changes its pose.
export const IeumiFigure = memo(function IeumiFigure() {
  const id = useId().replace(/:/g, '') + '-ieumi-'
  const paint = (name: string) => `url(#${id}${name})`
  return (
    <svg
      className="ieumi-figure"
      viewBox="0 0 1280 1280"
      aria-hidden="true"
      focusable="false"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <radialGradient id={id + 'paper'} cx="45%" cy="34%" r="70%">
          <stop stopColor="#fff4e5" />
          <stop offset=".65" stopColor="#fbeedc" />
          <stop offset=".9" stopColor="#f2e1ca" />
          <stop offset="1" stopColor="#d9ba8b" />
        </radialGradient>
        <radialGradient id={id + 'hand'} cx="39%" cy="25%" r="78%">
          <stop stopColor="#fff9ee" />
          <stop offset=".64" stopColor="#fceedb" />
          <stop offset=".9" stopColor="#eedac0" />
          <stop offset="1" stopColor="#d8b888" />
        </radialGradient>
        <radialGradient id={id + 'foot'} cx="48%" cy="65%" r="60%">
          <stop stopColor="#fff5e7" />
          <stop offset=".65" stopColor="#f6e8d6" />
          <stop offset="1" stopColor="#cfab78" />
        </radialGradient>
        <radialGradient id={id + 'foldShade'}>
          <stop stopColor="#80531c" stopOpacity=".75" />
          <stop offset=".65" stopColor="#96682d" stopOpacity=".28" />
          <stop offset="1" stopColor="#ae793c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + 'fold'} x2=".75" y2="1">
          <stop stopColor="#e2f8e8" />
          <stop offset=".75" stopColor="#b1e5cd" />
          <stop offset="1" stopColor="#85cbaa" />
        </linearGradient>
        <linearGradient id={id + 'green'} x1=".32" x2=".59" y2="1">
          <stop stopColor="#d0f482" />
          <stop offset=".34" stopColor="#a8dc58" />
          <stop offset=".78" stopColor="#75b331" />
          <stop offset="1" stopColor="#538419" />
        </linearGradient>
        <linearGradient id={id + 'stem'} x1=".28" x2=".8" y2=".3">
          <stop stopColor="#689e23" />
          <stop offset=".7" stopColor="#73ad2e" />
          <stop offset="1" stopColor="#508516" />
        </linearGradient>
        <linearGradient id={id + 'vein'} x1=".45" y1=".53" x2=".56" y2=".41">
          <stop stopColor="#498519" stopOpacity="0" />
          <stop offset=".55" stopColor="#438318" />
          <stop offset="1" stopColor="#1e560d" />
        </linearGradient>
        <linearGradient id={id + 'mint'} x1=".2" x2=".62" y2="1">
          <stop stopColor="#c7f4d7" />
          <stop offset=".55" stopColor="#a1e1bc" />
          <stop offset="1" stopColor="#5eae7f" />
        </linearGradient>
        <linearGradient id={id + 'tip'} x2=".4" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".67" stopColor="#ccf5dd" />
          <stop offset="1" stopColor="#85cb97" />
        </linearGradient>
        <radialGradient id={id + 'eye'} cx=".36" cy=".2" r=".82">
          <stop stopColor="#5c534e" />
          <stop offset=".42" stopColor="#413834" />
          <stop offset=".87" stopColor="#322b26" />
          <stop offset="1" stopColor="#241d18" />
        </radialGradient>
        <linearGradient id={id + 'cheek'} x2=".18" y2="1">
          <stop stopColor="#ffd7cd" />
          <stop offset="1" stopColor="#f69882" />
        </linearGradient>
        <radialGradient id={id + 'smile'} cx=".5" cy=".75" r=".76">
          <stop stopColor="#c45b5c" />
          <stop offset="1" stopColor="#55221d" />
        </radialGradient>
        <radialGradient id={id + 'tongue'}>
          <stop stopColor="#ffaca4" />
          <stop offset="1" stopColor="#ed7e79" />
        </radialGradient>
        <linearGradient id={id + 'strap'} x1=".41" y1=".68" x2=".57" y2=".27">
          <stop stopColor="#11483d" />
          <stop offset=".36" stopColor="#206257" />
          <stop offset=".78" stopColor="#287269" />
          <stop offset="1" stopColor="#41897b" />
        </linearGradient>
        <linearGradient id={id + 'rim'} x1=".45" x2=".57" y2="1">
          <stop stopColor="#52988c" />
          <stop offset=".25" stopColor="#27776a" />
          <stop offset=".68" stopColor="#17574b" />
          <stop offset="1" stopColor="#0c4035" />
        </linearGradient>
        <radialGradient id={id + 'pouch'} cx=".46" cy=".35" r=".74">
          <stop stopColor="#2d786e" />
          <stop offset=".8" stopColor="#1b6156" />
          <stop offset="1" stopColor="#10493e" />
        </radialGradient>
        <linearGradient id={id + 'lime'} x1=".26" x2=".67" y2="1">
          <stop stopColor="#f6fe8b" />
          <stop offset=".56" stopColor="#d1f24b" />
          <stop offset="1" stopColor="#82b921" />
        </linearGradient>
        <linearGradient id={id + 'sun'} x2=".25" y2="1">
          <stop stopColor="#ffef8b" />
          <stop offset=".5" stopColor="#ffcf39" />
          <stop offset="1" stopColor="#f3a812" />
        </linearGradient>
      </defs>

      <g fill={paint('foot')} stroke="#cba574" strokeWidth="5">
        <path d="M337 1122Q308 1168 335 1205C355 1235 410 1234 440 1229Q499 1220 496 1128Z" />
        <path d="M566 1129Q559 1218 624 1228C683 1237 727 1223 737 1183Q742 1154 730 1120Z" />
      </g>
      <g className="if-body">
        <path
          fill={paint('paper')}
          stroke="#cfaf83"
          strokeWidth="6"
          d="M422 350Q561 347 639 338C688 334 716 340 744 359Q869 436 916 518C953 585 923 701 904 799C903 939 918 1123 757 1141Q554 1155 336 1141C227 1137 186 1055 211 916Q228 805 197 693C165 497 224 360 422 350Z"
        />
        <ellipse fill={paint('foldShade')} cx="760" cy="476" rx="162" ry="85" transform="rotate(27 760 476)" />
        <path
          fill={paint('fold')}
          stroke="#86c9a6"
          strokeWidth="5"
          d="M692 344Q730 340 827 417Q906 481 926 542C895 487 790 521 752 496C714 471 741 356 692 344Z"
        />
        <path d="M658 350C753 326 704 466 748 494C784 519 896 483 920 537" fill="none" stroke="#fff5dc" strokeWidth="13" />
        <path d="M735 394C747 488 732 503 816 500Q887 500 904 516" fill="none" stroke="#e1ffea" strokeWidth="7" />

        <g className="if-sprout">
          <g className="if-leaf">
            <path
              fill={paint('green')}
              stroke="#719f26"
              strokeWidth="5"
              d="M517 350C511 279 437 337 332 310C237 286 183 201 163 134Q155 114 181 94C311 -25 574 12 558 247L556 327Z"
            />
            <path fill={paint('vein')} d="M304 122Q459 137 547 319Q483 210 304 122Z" />
            <path fill="#49891d" d="M341 209Q448 191 510 268Q448 212 341 209Z" />
            <path fill="#e7ff9b" opacity=".36" d="M184 98Q342 -30 494 93Q345 -18 184 98Z" />
          </g>
          <path fill={paint('stem')} d="M449 315Q511 302 511 361Q544 369 579 361Q576 318 611 311L563 292L540 321L509 277Z" />
          <g className="if-bud">
            <path
              fill={paint('mint')}
              stroke="#509e69"
              strokeWidth="5"
              d="M540 328C572 272 549 223 608 171Q676 114 782 172C756 290 704 314 629 312Q562 310 540 328Z"
            />
            <path fill="#397749" opacity=".47" d="M545 325Q584 223 637 234L782 173C711 221 706 310 653 280Q596 249 590 264Z" />
            <path fill={paint('tip')} d="M537 329C576 254 560 240 781 172C707 218 707 288 656 271C584 246 612 225 547 328Z" />
            <path fill="#f0ffea" opacity=".73" d="M566 271Q573 232 772 175Q594 230 566 271Z" />
          </g>
        </g>

        <g className="if-face">
          <g fill={paint('cheek')}>
            <ellipse cx="371" cy="675" rx="46" ry="36" />
            <ellipse cx="794" cy="675" rx="46" ry="36" />
          </g>
          <g className="if-gaze">
            <g className="if-eyes" fill={paint('eye')} stroke="#382921" strokeWidth="4">
              <ellipse cx="441" cy="606" rx="36" ry="53" />
              <ellipse className="if-wink" cx="723" cy="606" rx="36" ry="53" />
            </g>
          </g>
          <g className="if-mouth">
            <path fill={paint('smile')} stroke="#602922" strokeWidth="6" d="M522 650Q519 625 543 631Q583 643 622 631Q646 625 642 650C640 750 525 752 522 650Z" />
            <path fill={paint('tongue')} d="M535 688C551 660 615 660 629 688C613 732 552 735 535 688Z" />
          </g>
        </g>

        <g className="if-left">
          <path fill={paint('hand')} stroke="#d6b88d" strokeWidth="5" d="M232 765C162 806 95 883 121 947C143 1009 248 1012 272 943Q290 889 253 849L261 795Z" />
        </g>
        <g className="if-right">
          <path fill={paint('hand')} stroke="#d6b88d" strokeWidth="5" d="M899 832Q869 753 898 681C931 614 959 536 1027 546C1089 555 1104 638 1040 712Q988 776 899 832Z" />
          <g className="if-rays" fill={paint('sun')} stroke="#eeaf23" strokeWidth="5">
            <path d="M1002 481L1006 432C1010 401 1072 409 1060 441L1032 490Q1010 516 1002 481Z" />
            <path d="M1051 505L1081 464C1101 437 1143 481 1117 497L1072 525Q1040 540 1051 505Z" />
            <path d="M1089 540L1124 525C1152 510 1164 566 1131 564L1094 566Q1067 561 1089 540Z" />
          </g>
        </g>

        <g className="if-bag">
          <path fill="#ba8a4d" opacity=".27" d="M208 783Q345 904 558 999C566 1128 652 1129 783 1092Q879 1150 850 1060L655 952L214 737Z" />
          <path fill={paint('strap')} stroke="#14574b" strokeWidth="5" d="M197 774L210 739Q214 728 235 736C336 763 412 843 617 927L586 990C391 905 249 797 197 774Z" />
          <g transform="translate(485 903) rotate(27)">
            <rect x="-32" y="-43" width="64" height="86" rx="14" fill="none" stroke="#694f31" strokeWidth="25" opacity=".45" />
            <rect x="-32" y="-45" width="64" height="86" rx="14" fill="none" stroke={paint('hand')} strokeWidth="18" />
          </g>
          <path fill={paint('rim')} stroke="#175548" strokeWidth="5" d="M561 974C565 873 627 866 705 859L767 854C840 847 873 886 877 965Q885 1036 832 1065C704 1114 555 1132 561 974Z" />
          <path fill={paint('pouch')} stroke="#124e43" strokeWidth="6" d="M599 984C605 916 632 908 713 901C804 891 856 885 864 962Q870 1018 835 1048C866 1102 855 1137 779 1077C668 1086 592 1098 599 984Z" />
          <path fill="none" stroke="#60a79b" strokeWidth="5" opacity=".67" d="M605 963C621 903 661 912 775 898" />
          <path fill="none" stroke="#0b4339" strokeWidth="49" d="M681 992L713 1019L764 960L769 938" />
          <path fill="none" stroke={paint('hand')} strokeWidth="39" d="M680 985L713 1015L762 956L765 935" />
          <g className="if-badge">
            <path fill={paint('lime')} stroke="#619221" strokeWidth="3" d="M761 939C753 875 800 886 827 879Q828 931 784 932Q775 931 771 941Z" />
            <path fill="#659b25" d="M767 936Q774 909 816 891Q777 916 767 936Z" />
          </g>
        </g>
      </g>
    </svg>
  )
})
