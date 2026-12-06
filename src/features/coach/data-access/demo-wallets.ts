export interface DemoWallet {
  address: string
  title: string
  detail: string
  label: string
}

export const DEMO_WALLETS: DemoWallet[] = [
  {
    address: 'Ae9Jupqbu8WFWd6VZVS5EXJ7RZubZddd4QfERSbwzF6M',
    title: 'Memecoin trader',
    detail: 'About 20 trades a day',
    label: 'Memecoin trader, about 20 trades a day',
  },
  {
    address: '3GHBCcRmaMxJaQYAH3jap3Ki4oN4d6SfCQgfnkpt3WRC',
    title: 'Fast flipper',
    detail: 'Small sizes, quick exits',
    label: 'Fast flipper, small sizes',
  },
  {
    address: 'CJymkWednEuhiUGBzRbdNcyBLichyFvtmpv6bsi4SS1n',
    title: 'New-pool buyer',
    detail: 'Buys brand-new pools',
    label: 'Buys brand-new pools, many trades a day',
  },
]
