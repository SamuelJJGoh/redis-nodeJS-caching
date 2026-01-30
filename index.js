import express from "express";
import fetch from "node-fetch";
import redis from "redis";

const PORT = process.env.PORT || 8000;
const REDIS_PORT = process.env.REDIS_PORT || 6379;

const client = redis.createClient({
    url: `redis://localhost:${REDIS_PORT}`
});
client.on("error", (err) => console.error("Redis Client Error", err));

const app = express();

// Set response
function setResponse(username, repos) {
    return `<h2>${username} has ${repos} public GitHub repos</h2>`
}

// Make request to GitHub for data
async function getRepos(req, res, next) {
    try {
        console.log('Fetching data...');

        const { username } = req.params;

        const response = await fetch(`https://api.github.com/users/${username}`);
        const data = await response.json();

        const repos = data.public_repos;

        // Set data to Redis
        await client.setEx(username, 3600, String(repos));

        res.send(setResponse(username, repos));
    } catch (err) {
        console.error(err);
        res.status(500);
    }
}

// Cache middleware
async function cache(req, res, next) {
    const { username } = req.params;

    try {
        const data = await client.get(username);

        if (data !== null) {
            return res.send(setResponse(username, data));
        }

        return next();
    } catch (err) {
        return next(err);
    }
}

// Registers the route so cache runs first; if it doesn’t respond, getRepos runs next
app.get('/repos/:username', cache, getRepos); 

async function start() {
    await client.connect();
    app.listen(PORT, () => {
        console.log(`App listening on port ${PORT}`)
    })
}

start().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
