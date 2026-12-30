"use client";

import { use, useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LogoutDialog } from "@/components/logout-dialog";
import { ProfileDialog } from "@/components/profile-dialog";
import type { Profile } from "@/db/queries";
import { clearAccountPages } from "@/lib/offline";
import { countUnsent, discardAll, flushOutbox } from "@/lib/outbox";

// Sesi diakhiri lebih dulu, baru salinan di perangkat dihapus. Kalau dibalik,
// halaman yang sedang disimpan di latar bisa menulisnya lagi.
async function logout() {
  try {
    await signOut({ redirect: false });
  } catch {
    toast.error("Keluar butuh internet. Coba lagi setelah tersambung.");
    return;
  }
  discardAll();
  await clearAccountPages();
  window.location.href = "/login";
}

export function UserMenu({
  profile: profilePromise,
}: {
  // dikirim sebagai promise supaya layout tidak menunggu query-nya
  profile: Promise<Profile | null>;
}) {
  const profile = use(profilePromise);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unsent, setUnsent] = useState(0);
  if (!profile) return null;
  const { name, email, image } = profile;

  async function handleLogout() {
    await flushOutbox();
    const left = countUnsent();
    if (left > 0) setUnsent(left);
    else await logout();
  }

  const initials = (name ?? email)
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Menu akun">
              <Avatar className="h-8 w-8">
                {image && <AvatarImage src={image} alt={name ?? ""} />}
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          {/* GroupLabel di Base UI harus berada di dalam Menu.Group */}
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span>{name}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {email}
                </span>
              </div>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setProfileOpen(true)}>
            <UserRound />
            Profil
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={handleLogout}
          >
            <LogOut />
            Keluar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {profileOpen && (
        <ProfileDialog profile={profile} onClose={() => setProfileOpen(false)} />
      )}
      {unsent > 0 && (
        <LogoutDialog
          unsent={unsent}
          onLogout={logout}
          onClose={() => setUnsent(0)}
        />
      )}
    </>
  );
}
