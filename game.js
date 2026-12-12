// reference to the canvas element from index.html
const canvas = document.getElementById("gameCanvas");
// 2D drawing context; all drawing on the canvas goes through it
const ctx = canvas.getContext("2d");

const FRAME_TIME = 1000 / 120; // how often game updates in ms
const MAX_FRAME_TIME = 50; // max frame duration in ms (so that changing browser tab and coming back to the game continues the game where it was left off)
let lastTimestamp = 0; // used when comparing timestamp provided to gameLoop function

// font constants
const FONTS = "Helvetica, Verdana, sans-serif";
const TITLE_FONT_SIZE = 36;
const SUBTITLE_FONT_SIZE = 18;
const SPACE_BELOW_TITLE = 10;
const GAME_OVER_FONT_SIZE = 40;
const SCORE_FONT_SIZE = 20;

// player constants
const PLAYER_WIDTH = 80;
const PLAYER_HEIGHT = 15;
const PLAYER_SPEED = 4;
const PLAYER_OFFSET_FROM_BOTTOM = 20;

// brick constants
const BRICK_ROWS = 5;
const BRICK_COLUMNS = 10;
const BRICK_COUNT = BRICK_ROWS * BRICK_COLUMNS;
const BRICK_WIDTH = 50;
const BRICK_HEIGHT = 20;
const SPACE_BETWEEN_BRICKS_HORIZONTAL = 30;
const SPACE_BETWEEN_BRICKS_VERTICAL = 15;
const BRICKS_OFFSET_HORIZONTAL = canvas.width / 2 - BRICK_COLUMNS * BRICK_WIDTH / 2 - (BRICK_COLUMNS - 1) * SPACE_BETWEEN_BRICKS_HORIZONTAL / 2;
const BRICKS_OFFSET_VERTICAL = 80;
const BRICK_CORNER_THRESHOLD = 2;

// ball constants
const BALL_SIZE = 10;
const BASE_BALL_SPEED = 2; // ball speed in one axis (not diagonal)
const MAX_BALL_SPEED = 4; // max speed is limited to avoid collision bugs
const BALL_CORNER_HIT_SPEEDUP = 0.4;

// player object (paddle), contains player position of the top-left corner and horizontal speed
const player = {
  x: 0,
  y: 0,
  speed: 0
}

// ball contains position of the top-left corner, movement directions and current ball speed
const ball = {
  x: 0, y: 0,
  dx: 0, // direction of horizontal change per frame (+ = right, - = left)
  dy: 0, // direction of vertical change per frame (+ = down, - = up)
  speed: BASE_BALL_SPEED
}

// 2D array of brick objects [row][column], filled in createBricks()
const bricks = [];
// brick colors by row, top to bottom
const brickColors = ["rgb(153, 51, 0)", "rgb(255, 0, 0)", "rgb(255, 153, 204)", "rgb(0, 255, 0)", "rgb(255, 255, 153)"]

let gameState = "START"; // can be START, PLAYING or GAME_OVER
let goLeft = false;
let goRight = false;
let score = 0;
let bestScore = 0;
let brickCount = BRICK_COUNT;

// used for tracking time to update the game so different screen refresh rates don't impact game speed so much
let timeAccumulator = 0;

// Web Audio API context used for generating sound effects
let audioCtx = new AudioContext();

// plays a sound given frequency (Hz) and duration (s)
function playSound(frequency, duration) {
  let osc = audioCtx.createOscillator();
  let gain = audioCtx.createGain();
  osc.type = "square";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

// moves the paddle according to the pressed keys, keeps it inside the canvas
function updatePlayer() {
  player.speed = 0;
  // if both left and right are pressed they cancel each other out
  if (goLeft) {
    player.speed -= PLAYER_SPEED;
  }
  if (goRight) {
    player.speed += PLAYER_SPEED;
  }
  player.x += player.speed;
  if (player.x < 0) {
    player.x = 0;
  }
  if (player.x > canvas.width - PLAYER_WIDTH) {
    player.x = canvas.width - PLAYER_WIDTH;
  }
}

// checks for ball collides with a given rectangle and updates ball direction, as well as speed if corner is hit
// returns true if collision happened
function checkBallRectCollision(x, y, w, h) {
  // ball speed must be smaller than half of the smallest size of any other rectangle
  // which does collision checks with the ball
  if (x - BALL_SIZE <= ball.x && ball.x <= x + w &&
    y - BALL_SIZE <= ball.y && ball.y <= y + h) {
    // ball is colliding with rect
    if (Math.min(ball.y + BALL_SIZE - y, y + h - ball.y) <= BRICK_CORNER_THRESHOLD &&
      Math.min(ball.x + BALL_SIZE - x, x + w - ball.x)  <= BRICK_CORNER_THRESHOLD) {
      // colliding with a corner
      if (ball.y + BALL_SIZE - y < y + h - ball.y && ball.dy > 0 ||
          ball.y + BALL_SIZE - y > y + h - ball.y && ball.dy < 0 ) {
        // if colliding with a top corner going up, vertical speed doesn't change
        // if colliding with a bottom corner going down, vertical speed doesn't change
        ball.dy = -ball.dy;
      }
      if (ball.x + BALL_SIZE - x < x + w - ball.x && ball.dx > 0 ||
          ball.x + BALL_SIZE - x > x + w - ball.x && ball.dx < 0) {
        // if colliding with a left corner going left, horizontal speed doesn't change
        // if colliding with a right corner going right, horizontal speed doesn't change
        ball.dx = -ball.dx;
      }
      ball.speed += BALL_CORNER_HIT_SPEEDUP;
      if (ball.speed > MAX_BALL_SPEED) {
        ball.speed = MAX_BALL_SPEED;
      }
    } else if (Math.min(ball.y + BALL_SIZE - y, y + h - ball.y) >
      Math.min(ball.x + BALL_SIZE - x, x + w - ball.x)) {
      ball.dx = -ball.dx;
    }
    else {
      ball.dy = -ball.dy;
    }
    return true;
  }
  return false;
}

// checks for collisions and updates ball's direction if needed
function updateBall() {
  ball.x += ball.dx * ball.speed;
  ball.y += ball.dy * ball.speed;

  // check collision with bricks
  for (let i = 0; i < BRICK_ROWS; i++) {
    for (let j = 0; j < BRICK_COLUMNS; j++) {
      if (bricks[i][j].alive) {
        if (checkBallRectCollision(bricks[i][j].x, bricks[i][j].y, BRICK_WIDTH, BRICK_HEIGHT)) {
          bricks[i][j].alive = false;
          score++;
          brickCount--;
          playSound(400 + i * 20, 0.2);
          return;
        }
      }
    }
  }

  // check collision with right wall
  if (ball.dx > 0 && ball.x + BALL_SIZE > canvas.width) {
    ball.dx = -ball.dx;
    playSound(340, 0.2);
  }
  // check collision with left wall
  else if (ball.dx < 0 && ball.x < 0) {
    ball.dx = -ball.dx;
    playSound(340, 0.2);
  }
  // check collision with top wall
  else if (ball.dy < 0 && ball.y < 0) {
    ball.dy = -ball.dy;
    playSound(340, 0.2);
  }
  // check collision with player
  else if (player.x - BALL_SIZE <= ball.x && ball.x <= player.x + PLAYER_WIDTH) {
    // collision possible based on x axis
    if (player.y + ball.speed >= ball.y + BALL_SIZE && ball.y + BALL_SIZE >= player.y) {
      // ball bounces back up; checks if the ball wasn't colliding with player's top last frame
      ball.dy = -ball.dy;
      playSound(240, 0.2);
    } else if (ball.y >= player.y) {
      // ball bounces from the sides of the player, continues going down
      if (ball.x > player.x + PLAYER_WIDTH / 2) {
        // ball hits player from the right
        ball.dx = Math.abs(ball.dx);
      } else {
        // ball hits player from the left
        ball.dx = -Math.abs(ball.dx);
      }
      playSound(210, 0.2);
    }
  }
  // check if ball is off-screen
  if (ball.y > canvas.height) {
    gameState = "GAME_OVER";
  }
}

// function for drawing rectangles for all objects (paddle, ball, bricks)
function drawRect(x, y, width, height, color) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}

// draws the paddle (player)
function drawPlayer() {
  drawRect(player.x, player.y, PLAYER_WIDTH, PLAYER_HEIGHT, "white");
}

// draws the ball
function drawBall() {
  drawRect(ball.x, ball.y, BALL_SIZE, BALL_SIZE, "white");
}

// draws the bricks that haven't been destroyed yet, colored by their row
function drawBricks() {
  for (let i = 0; i < BRICK_ROWS; i++) {
    for (let j = 0; j < BRICK_COLUMNS; j++) {
      if (bricks[i][j].alive) {
        drawRect(bricks[i][j].x, bricks[i][j].y, BRICK_WIDTH, BRICK_HEIGHT, brickColors[i]);
      }
    }
  }
}

// draws the current score and the best score
function drawScore() {
  ctx.save();
  ctx.font = `bold ${SCORE_FONT_SIZE}px ${FONTS}`;
  ctx.fillStyle = "white";
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(`CURRENT SCORE: ${score}`, 20, 20);

  ctx.textAlign = "right";
  ctx.fillText(`BEST SCORE: ${bestScore}`, canvas.width - 100, 20);

  ctx.restore();
}

// draws the start screen
function drawStartScreen() {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${TITLE_FONT_SIZE}px ${FONTS}`;
  ctx.fillStyle = "white";
  ctx.fillText("BREAKOUT", canvas.width / 2, canvas.height / 2);

  ctx.font = `italic bold ${SUBTITLE_FONT_SIZE}px ${FONTS}`;
  ctx.textBaseline = "top";
  ctx.fillText("Press SPACE to begin", canvas.width / 2, canvas.height / 2 + TITLE_FONT_SIZE / 2 + SPACE_BELOW_TITLE);
}

// draws the game over or the win screen
function drawGameOverScreen() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "yellow";
  ctx.font = `bold ${GAME_OVER_FONT_SIZE}px ${FONTS}`;
  if (brickCount === 0) {
    ctx.fillText("YOU WIN!", canvas.width / 2, canvas.height / 2);
  } else {
    ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2);
  }
  ctx.restore();
}

// creates a new grid of bricks, calculates their positions
function createBricks() {
  for (let i = 0; i < BRICK_ROWS; i++) {
    bricks[i] = [];
    for (let j = 0; j < BRICK_COLUMNS; j++) {
      bricks[i].push({
        x: BRICKS_OFFSET_HORIZONTAL + j * (SPACE_BETWEEN_BRICKS_HORIZONTAL + BRICK_WIDTH),
        y: BRICKS_OFFSET_VERTICAL + i * (SPACE_BETWEEN_BRICKS_VERTICAL + BRICK_HEIGHT),
        alive: true
      })
    }
  }
}

// resets everything for a new game: paddle in the center, new bricks,
// ball on top of the paddle moving up at 45 degrees to a random side, score reset to 0
function startGame() {
  gameState = "PLAYING";
  player.speed = 0;
  player.x = canvas.width / 2 - PLAYER_WIDTH / 2;
  player.y = canvas.height - PLAYER_HEIGHT - PLAYER_OFFSET_FROM_BOTTOM;

  createBricks();
  brickCount = BRICK_COUNT;

  ball.speed = BASE_BALL_SPEED;
  ball.dy = -1;
  ball.dx = Math.random() > 0.5 ? 1 : -1;
  ball.x = player.x + PLAYER_WIDTH / 2 - BALL_SIZE / 2;
  ball.y = player.y - BALL_SIZE;

  score = 0;

  audioCtx.resume();

  lastTimestamp = 0;
}

// main game loop which runs every frame
function gameLoop(timestamp) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (lastTimestamp === 0) {
    timeAccumulator = 0;
    lastTimestamp = timestamp;
  } else {
    timeAccumulator += Math.min(timestamp - lastTimestamp, MAX_FRAME_TIME);
    lastTimestamp = timestamp;
  }

  if (gameState === "START") {
    drawStartScreen();
  }
  else if (gameState === "PLAYING") {
    while (timeAccumulator >= FRAME_TIME && gameState === "PLAYING") {
      // updates the game positions and checks for collisions more times depending on how much time has passed since the last frame
      timeAccumulator -= FRAME_TIME;
      updatePlayer();
      updateBall();

      if (brickCount === 0) {
        gameState = "GAME_OVER";
      }
    }
    drawPlayer();
    drawBall();
    drawBricks();
    drawScore();
  } else if (gameState === "GAME_OVER") {
    drawPlayer();
    drawBall();
    drawBricks();
    drawScore();
    drawGameOverScreen();
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("bestScore", bestScore);
    }
  }
  requestAnimationFrame(gameLoop);
}

// key pressed: SPACE starts the game (or returns to the start screen after game over),
// left/right arrows or A/D move the paddle
// preventDefault stops these keys from scrolling the page
document.addEventListener("keydown", function (e) {
  // console.log(e.key, e.code);
  if (e.code === "Space") {
    e.preventDefault();
    if (gameState === "START") {
      startGame();
    } else if (gameState === "GAME_OVER") {
      gameState = "START";
    }
  }
  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    e.preventDefault();
    goLeft = true;
  }
  if (e.code === "ArrowRight" || e.code === "KeyD") {
    e.preventDefault();
    goRight = true;
  }
});

// key released: stop moving the paddle in that direction
document.addEventListener("keyup", function (e) {
  // console.log(e.key, e.code);
  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    e.preventDefault();
    goLeft = false;
  }
  if (e.code === "ArrowRight" || e.code === "KeyD") {
    e.preventDefault();
    goRight = false;
  }
});

// loads the best score saved from previous games
if (localStorage.getItem("bestScore")) {
  bestScore = Number(localStorage.getItem("bestScore"));
} else {
  bestScore = 0;
}

// starts the game loop
requestAnimationFrame(gameLoop);
