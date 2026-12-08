import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/*
 * Saldo poena na ovom uređaju (localStorage `jetbrains-wallet`), nezavisan od globalnog leaderboard-a.
 * Puni ga svaka odigrana partija (ceo skor ide u saldo, `finishGame` u app store-u), a slot aparat
 * sa tri bubnja sa njega skida ulog za svaki spin i na njega dodaje dobitak (ulog × množilac proizvoda).
 */

/** Početni saldo, da aparat može da se proba i pre prve partije. */
export const START_BALANCE = 500

/** Ulozi koje igrač bira na aparatu (− / +, ← / →). */
export const BETS = [10, 25, 50, 100, 250, 500, 1000]

const DEFAULT_BET = 50

const toPoints = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0)

export const useWalletStore = create(
  persist(
    (set, get) => ({
      balance: START_BALANCE,
      bet: DEFAULT_BET,

      /** Dodaje poene (skor partije, dobitak na aparatu). */
      deposit: (points) => {
        const amount = toPoints(points)
        if (amount) set((s) => ({ balance: s.balance + amount }))
      },

      /** Skida poene ako ih ima dovoljno; vraća da li je uspelo. */
      spend: (points) => {
        const amount = toPoints(points)
        if (!amount || get().balance < amount) return false
        set((s) => ({ balance: s.balance - amount }))
        return true
      },

      /** Pomera ulog za `direction` (−1 / +1) po listi BETS; vraća novi ulog. */
      stepBet: (direction) => {
        const index = Math.max(0, BETS.indexOf(get().bet))
        const bet = BETS[Math.min(BETS.length - 1, Math.max(0, index + direction))]
        set({ bet })
        return bet
      },
    }),
    {
      name: 'jetbrains-wallet',
      version: 1,
      partialize: ({ balance, bet }) => ({ balance, bet }),
      merge: (persisted, current) => ({
        ...current,
        balance: Number.isInteger(persisted?.balance) && persisted.balance >= 0 ? persisted.balance : current.balance,
        bet: BETS.includes(persisted?.bet) ? persisted.bet : current.bet,
      }),
    },
  ),
)
