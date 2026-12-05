import { PRODUCTS } from '../../data/products.js'

/** Nasumičan izbor, uz pravilo da isti IDE ne može da ispadne dva puta zaredom. */
export function pickProduct(previousId) {
  const pool = PRODUCTS.filter((product) => product.id !== previousId)
  return pool[Math.floor(Math.random() * pool.length)]
}
