import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-blue">
      <div className="mx-auto grid min-h-dvh max-w-[1100px] items-center gap-10 px-5 py-10 lg:grid-cols-[1fr_440px]">
        <div className="hidden text-white lg:block">
          <Link href="/" className="text-[15px] font-bold opacity-90">ShiftSync</Link>
          <p className="mt-6 max-w-[16ch] text-[56px] leading-[1.02] font-extrabold tracking-[-0.03em]">
            Графік, що складається сам.
          </p>
          <p className="mt-5 max-w-[42ch] text-[18px] text-white/85">
            Команда вказує, коли може працювати. Ви натискаєте «Скласти» і бачите, яку зміну ніхто не взяв.
          </p>
        </div>
        <div className="w-full">
          <Link href="/" className="mb-6 block text-center text-[17px] font-extrabold text-white lg:hidden">ShiftSync</Link>
          {children}
        </div>
      </div>
    </div>
  );
}
