"use client";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui";

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button variant="ghost" onClick={async () => { await authClient.signOut(); router.push("/login"); }}>
      Cerrar sesión
    </Button>
  );
}
