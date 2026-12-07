#!/usr/bin/env node
"use strict";

const readline = require("node:readline");
const { stdin, stdout } = require("node:process");
const { PrismaClient, UserRole } = require("@prisma/client");
const { hash } = require("bcryptjs");

const prisma = new PrismaClient();

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Cette commande doit être exécutée dans un terminal interactif sécurisé.");
  }

  return new Promise((resolve, reject) => {
    stdout.write(question);
    let value = "";
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          cleanup();
          reject(new Error("Opération annulée."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        if (char >= " " && char !== "\u007f") value += char;
      }
    };
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function main() {
  console.log("\nSOATY — création sécurisée du premier administrateur\n");
  const email = (await ask("Adresse courriel : ")).toLowerCase();
  const name = await ask("Nom complet : ");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Adresse courriel invalide.");
  }
  if (name.length < 2 || name.length > 120) {
    throw new Error("Le nom doit contenir entre 2 et 120 caractères.");
  }

  const password = await askHidden("Mot de passe (saisie masquée, 14 caractères minimum) : ");
  const confirmation = await askHidden("Confirmer le mot de passe : ");
  if (password.length < 14 || password.length > 128) {
    throw new Error("Le mot de passe doit contenir entre 14 et 128 caractères.");
  }
  if (password !== confirmation) throw new Error("Les mots de passe ne correspondent pas.");

  const passwordHash = await hash(password, 12);

  await prisma.$transaction(async (tx) => {
    const existingAdmin = await tx.user.count({ where: { role: UserRole.ADMIN } });
    if (existingAdmin > 0) {
      throw new Error("Un administrateur existe déjà. Le bootstrap initial est verrouillé.");
    }

    await tx.user.create({
      data: {
        email,
        name,
        passwordHash,
        role: UserRole.ADMIN,
        active: true,
      },
    });
  }, { isolationLevel: "Serializable" });

  console.log("\nAdministrateur initial créé. Conservez le mot de passe dans un gestionnaire sécurisé.");
  console.log("Aucun mot de passe ni hash n'a été affiché.");
}

main()
  .catch((error) => {
    console.error("\nÉchec du provisionnement :", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
