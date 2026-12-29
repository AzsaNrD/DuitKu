"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setEffects3D, useEffects3D } from "@/lib/effects-3d";
import { setSnow, useSnow } from "@/lib/snow";

export function ThemeToggle() {
  const { setTheme } = useTheme();
  const snow = useSnow();
  const effects3D = useEffects3D();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon">
            <Sun className="h-5 w-5 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
            <Moon className="absolute h-5 w-5 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
            <span className="sr-only">Ganti tema</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setTheme("light")}>
          Terang
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")}>
          Gelap
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")}>
          Sistem
        </DropdownMenuItem>
        {(snow.inSeason || effects3D.available) && <DropdownMenuSeparator />}
        {effects3D.available && (
          <DropdownMenuCheckboxItem
            checked={effects3D.on}
            onCheckedChange={setEffects3D}
          >
            Animasi 3D
          </DropdownMenuCheckboxItem>
        )}
        {snow.inSeason && (
          <DropdownMenuCheckboxItem checked={snow.on} onCheckedChange={setSnow}>
            Efek salju
          </DropdownMenuCheckboxItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
