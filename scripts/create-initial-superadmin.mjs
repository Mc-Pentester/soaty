#!/usr/bin/env node
import readline from "node:readline";
import { stdin, stdout } from "node:process";
import { PrismaClient, UserRole } from "@prisma/client";
import { compare, hash } from "bcryptjs";

const prisma = new PrismaClient();

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); });
  });
}

function askHidden(question) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") throw new Error("Cette commande doit être exécutée dans un terminal interactif sécurisé.");
  return new Promise((resolve, reject) => {
    stdout.write(question);
    let value = "";
    const cleanup = () => { stdin.removeListener("data", onData); stdin.setRawMode(false); stdin.pause(); };
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") { cleanup(); reject(new Error("Opération annulée.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); stdout.write("\n"); resolve(value); return; }
        if (char === "\u007f" || char === "\b") { value = value.slice(0, -1); continue; }
        if (char >= " " && char !== "\u007f") value += char;
      }
    };
    stdin.setRawMode(true); stdin.resume(); stdin.on("data", onData);
  });
}

async function main() {
  const remoteMode = process.env.GITHUB_ACTIONS === "true";
  console.log("\nSOATY — provisionnement initial du superadministrateur de plateforme\n");

  let email, name, password, confirmation, verifiedCurrentPassword;
  if (remoteMode) {
    if (process.env.SOATY_TARGET_ENVIRONMENT !== "non-production") {
      throw new Error("Cible refusée : le provisionnement distant est limité à l'environnement non-production.");
    }
    if (process.env.SUPERADMIN_BOOTSTRAP_CONFIRMATION !== "CREATE_INITIAL_SUPERADMIN") {
      throw new Error("Confirmation explicite du provisionnement absente ou invalide.");
    }
    email = (process.env.SUPERADMIN_EMAIL ?? "").trim().toLowerCase();
    name = (process.env.SUPERADMIN_NAME ?? "").trim();
    password = process.env.SUPERADMIN_PASSWORD ?? "";
    confirmation = password;
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL est absent.");
    if (name.length < 2 || name.length > 120) throw new Error("SUPERADMIN_NAME doit contenir entre 2 et 120 caractères.");
    if (password.length < 14 || password.length > 128) throw new Error("SUPERADMIN_PASSWORD doit contenir entre 14 et 128 caractères.");
  } else {
    email = (await ask("Adresse courriel : ")).toLowerCase();
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Adresse courriel invalide.");

  const existing = await prisma.user.findUnique({
    where: { email }, select: { id: true, name: true, role: true, active: true, passwordHash: true },
  });
  let passwordHash;
  if (remoteMode && existing) {
    throw new Error("Ce compte existe déjà. Le workflow distant ne peut ni promouvoir ni modifier un compte existant.");
  }
  if (existing) {
    if (existing.role !== UserRole.ADMIN || !existing.active) throw new Error("Ce compte existe mais ne peut pas être promu. Utilisez un compte ADMIN actif.");
    verifiedCurrentPassword = await askHidden("Mot de passe actuel du compte ADMIN (saisie masquée) : ");
    if (!(await compare(verifiedCurrentPassword, existing.passwordHash))) throw new Error("Authentification du compte existant refusée.");
  } else {
    if (!remoteMode) {
      name = await ask("Nom complet : ");
      if (name.length < 2 || name.length > 120) throw new Error("Le nom doit contenir entre 2 et 120 caractères.");
      password = await askHidden("Nouveau mot de passe (14 caractères minimum, saisie masquée) : ");
      confirmation = await askHidden("Confirmer le mot de passe : ");
    }
    if (password.length < 14 || password.length > 128) throw new Error("Le mot de passe doit contenir entre 14 et 128 caractères.");
    if (password !== confirmation) throw new Error("Les mots de passe ne correspondent pas.");
    passwordHash = await hash(password, 12);
  }

  await prisma.$transaction(async (tx) => {
    const existingSuperadmins = await tx.user.count({ where: { role: UserRole.SUPERADMIN } });
    if (existingSuperadmins > 0) throw new Error("Un superadministrateur existe déjà. Le bootstrap initial est verrouillé.");

    if (existing) {
      const current = await tx.user.findUnique({ where: { id: existing.id }, select: { role: true, active: true, passwordHash: true } });
      if (!current || current.role !== UserRole.ADMIN || !current.active || !(await compare(verifiedCurrentPassword, current.passwordHash))) {
        throw new Error("Le compte a changé ou la vérification du mot de passe a échoué.");
      }
      const promoted = await tx.user.update({
        where: { id: existing.id }, data: { role: UserRole.SUPERADMIN, sessionVersion: { increment: 1 } },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: { action: "UPDATE", entityType: "User", entityId: promoted.id,
          before: { role: UserRole.ADMIN }, after: { role: UserRole.SUPERADMIN },
          reason: "Bootstrap initial du superadministrateur via CLI" },
      });
    } else {
      const created = await tx.user.create({
        data: { email, name, passwordHash, role: UserRole.SUPERADMIN, active: true }, select: { id: true },
      });
      await tx.auditLog.create({
        data: { action: "CREATE", entityType: "User", entityId: created.id,
          after: { email, name, role: UserRole.SUPERADMIN, active: true },
          reason: remoteMode ? "Bootstrap initial distant en environnement non-production" : "Bootstrap initial du superadministrateur via CLI" },
      });
    }
  }, { isolationLevel: "Serializable" });

  console.log("\nSuperadministrateur de plateforme provisionné avec succès.");
  console.log("Le compte SUPERADMIN est distinct des administrateurs opérationnels.");
  console.log("Aucun mot de passe ni hash n'a été affiché.");
}

main().catch((error) => { console.error("\nÉchec du provisionnement :", error.message); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
