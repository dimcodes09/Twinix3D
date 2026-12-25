import './ui.css'
import gsap from 'gsap'; import { ScrollTrigger } from 'gsap/ScrollTrigger'; import Lenis from 'lenis'
import { reduced } from './kit.js'
gsap.registerPlugin(ScrollTrigger); export { gsap, ScrollTrigger }
export function smooth() { if (reduced) return null; const l = new Lenis({ lerp: .11 }); l.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => l.raf(t * 1000)); gsap.ticker.lagSmoothing(0); return l }
export function switcher(n) { const d = document.createElement('nav'); d.className = 'sw'; d.setAttribute('aria-label', 'Design samples'); d.innerHTML = '<a href="./index.html" aria-label="All samples">All</a>' + [1, 2, 3, 4].map(i => `<a href="./sample-${i}.html" ${i === n ? 'aria-current="page"' : ''}>${i}</a>`).join(''); document.body.append(d) }
export const portrait = () => innerWidth / innerHeight < .85
