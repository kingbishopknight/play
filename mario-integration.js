/**
 * Mario-Sphere Integration Bridge
 * Connects the Sphere wallet and leaderboard backend to the Mario game engine.
 */
(function () {
    "use strict";

    var API_BASE = 'https://10u7j45wk3.execute-api.eu-west-1.amazonaws.com/prod';

    // Listen for deposit confirmation and unpause the game
    window.addEventListener('sphere-deposit-paid', function () {
        waitForFSM(function (game) {
            // Reset the game to 1-1 with fresh state
            game.setMap('1-1');
            // Unpause after a short delay to let the map load
            setTimeout(function () {
                game.GamesRunner.play();
                if (window.SphereWallet) {
                    window.SphereWallet.updateUI('playing');
                }
            }, 100);
        });
    });

    function waitForFSM(callback) {
        // The global FSM may be set as a property on the UserWrapper
        // Check a few common patterns
        if (typeof FSM !== 'undefined' && FSM && FSM.GamesRunner) {
            callback(FSM);
            return;
        }
        // Also check if game is accessible via the global UserWrapper
        var check = setInterval(function () {
            if (typeof FSM !== 'undefined' && FSM && FSM.GamesRunner) {
                clearInterval(check);
                callback(FSM);
            }
        }, 100);
        // Give up after 10 seconds
        setTimeout(function () { clearInterval(check); }, 10000);
    }

    // Leaderboard API
    window.MarioLeaderboard = {
        backendAvailable: false,

        init: function () {
            if (!API_BASE) {
                this.hideLeaderboard();
                return;
            }
            var self = this;
            fetch(API_BASE + '/leaderboard/daily?limit=1', { method: 'GET' })
                .then(function (response) {
                    if (response.ok) {
                        self.backendAvailable = true;
                        self.showLeaderboard();
                        self.fetchDailyTop3();
                        setInterval(function () { self.fetchDailyTop3(); }, 30000);
                    } else {
                        self.hideLeaderboard();
                    }
                })
                .catch(function () {
                    console.log('Leaderboard backend not available');
                    self.hideLeaderboard();
                });
        },

        showLeaderboard: function () {
            var el = document.getElementById('header-right');
            if (el) el.style.display = 'block';
        },

        hideLeaderboard: function () {
            var el = document.getElementById('header-right');
            if (el) el.style.display = 'none';
        },

        submitScore: function (score, coins, gameStartTime) {
            if (!this.backendAvailable || !API_BASE) return;

            var nickname = null;
            if (window.SphereWallet && window.SphereWallet.identity) {
                nickname = window.SphereWallet.identity.nametag || null;
            }
            if (!nickname) return;

            var duration = gameStartTime ? Math.floor((Date.now() - gameStartTime) / 1000) : 0;

            fetch(API_BASE + '/scores', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nickname: nickname,
                    score: score,
                    coins: coins,
                    gameplay_hash: '',
                    game_duration: duration
                })
            })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                console.log('Score submitted:', data);
                // Refresh leaderboard after submission
                window.MarioLeaderboard.fetchDailyTop3();
            })
            .catch(function (err) {
                console.error('Score submission failed:', err);
            });
        },

        fetchDailyTop3: function () {
            if (!API_BASE) return;
            var self = this;
            fetch(API_BASE + '/leaderboard/daily?limit=3')
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    self.displayTop3(data.leaderboard || []);
                })
                .catch(function (err) {
                    console.error('Failed to fetch leaderboard:', err);
                });
        },

        displayTop3: function (entries) {
            var container = document.getElementById('header-lb-entries');
            if (!container) return;

            if (entries.length === 0) {
                container.innerHTML = '<div class="lb-empty">No scores yet today</div>';
                return;
            }

            var rankColors = ['#FFD700', '#C0C0C0', '#CD7F32'];
            var html = '';
            for (var i = 0; i < entries.length; i++) {
                var entry = entries[i];
                var color = rankColors[i] || '#fff';
                html += '<div class="lb-entry">' +
                    '<span class="lb-rank" style="color:' + color + '">' + entry.rank + '.</span> ' +
                    '<span class="lb-name">' + entry.nickname + '</span> ' +
                    '<span class="lb-score">' + entry.score.toLocaleString() + '</span>' +
                    '</div>';
            }
            container.innerHTML = html;
        },

        showGameOver: function (score, coinsCollected) {
            var statusMsg = document.getElementById('sphere-status-msg');
            if (statusMsg) {
                statusMsg.style.display = 'block';
                statusMsg.innerHTML = 'Game over! Score: <strong>' + score.toLocaleString() + '</strong> | Earned: <strong>' + coinsCollected + ' UCT</strong>';
            }
        }
    };

    // Initialize leaderboard on page load
    window.addEventListener('load', function () {
        window.MarioLeaderboard.init();
    });
})();
