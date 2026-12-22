"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const locales = [
  { code: "en", label: "English", triggerLabel: "EN" },
  { code: "zh-CN", label: "中文", triggerLabel: "中" },
  { code: "ko", label: "한국어", triggerLabel: "한" },
  { code: "fr", label: "Français", triggerLabel: "FR" },
] as const;

function persistLocale(locale: string) {
  document.cookie = `locale=${encodeURIComponent(locale)};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}

export function LanguageSwitcher() {
  const currentLocale = useLocale();
  const router = useRouter();

  const handleChange = (locale: string) => {
    persistLocale(locale);
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <span className="text-xs font-medium">
            {currentLocale === "zh-CN" ? "中" : currentLocale === "ko" ? "한" : currentLocale === "fr" ? "FR" : "EN"}
          </span>
          <span className="sr-only">Switch language</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((locale) => (
          <DropdownMenuItem
            key={locale.code}
            onClick={() => handleChange(locale.code)}
            className={currentLocale === locale.code ? "font-medium" : ""}
          >
            {locale.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
