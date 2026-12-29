/** Starts the fake car, its control panel and the screen. Ctrl+C stops the three. */
const run = (cwd: string, script: string) => Bun.spawn(['bun', 'run', script], { cwd, stdout: 'inherit', stderr: 'inherit' })

const processes = [run('apps/simulator', 'sim'), run('apps/simulator', 'web'), run('apps/screen', 'dev')]
const stop = () => processes.forEach(child => child.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
console.log('Banc d’essai : http://localhost:5173 (écran seul : http://localhost:5174)')

await Promise.race(processes.map(child => child.exited))
stop()
export {}
