import { cn } from "@/lib/cn";

type VerbaLogoProps = React.ComponentProps<"svg"> & { className?: string };

export const VerbaLogo = ({ className, ...rest }: VerbaLogoProps) => {
  return (
    <svg
      width="112"
      height="29"
      viewBox="0 0 112 29"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("", className)}
      {...rest}
    >
      <path
        d="M13.5 2V10.3433C13.5 12.1837 11.2434 13.0699 9.99109 11.7212L4.725 6.05M27 15.5H18.6567C16.8163 15.5 15.9301 13.2434 17.2788 11.9911L22.95 6.725M13.5 29V20.6567C13.5 18.8163 15.7566 17.9301 17.0089 19.2788L22.275 24.95M0 15.5L8.34326 15.5C10.1837 15.5 11.0699 17.7566 9.72118 19.0089L4.05 24.275"
        stroke="var(--color-primary)"

        strokeWidth="4"
      />
      <text
        x="38"
        y="21.5"
        fill="currentColor"
        fontSize="21"
        fontWeight="600"
        letterSpacing="-0.02em"
      >
        Verba
      </text>
    </svg>
  );
};
