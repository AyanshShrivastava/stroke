-- Attach only in an isolated test session. Supply the project's elapsed-game clock.
return function(strategy, runId, now)
    local origin = now()
    local rows = {{strategy = strategy, run_id = runId, game_event = "start", seconds = 0}}
    local function record(gameEvent, balance, level)
        local elapsed = now() - origin
        assert(elapsed >= 0 and (#rows == 0 or elapsed >= rows[#rows].seconds), "Clock moved backwards")
        table.insert(rows, {strategy = strategy, run_id = runId, game_event = gameEvent,
            seconds = elapsed, balance = balance, level = level})
    end
    return record, rows
end
