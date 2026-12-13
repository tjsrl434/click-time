const elements = {};
for (const element of document.querySelectorAll('[id]')) {
    elements[element.id] = element;
}
const { target, clock, prompt, hint, welcome, nickname, age } = elements;
const testApp = elements['test-app'];
const profileForm = elements['profile-form'];
const storageKey = 'portfolio.reaction-time.records.v1';

const ageStats = {
    '18–24': { mean: 217.9, sd: 19.5 },
    '25–31': { mean: 221.0, sd: 22.8 },
    '32–38': { mean: 224.8, sd: 23.4 },
    '39–45': { mean: 227.7, sd: 26.6 },
    '46–51': { mean: 233.6, sd: 27.2 },
    '51–58': { mean: 236.4, sd: 27.0 },
    '59–65': { mean: 239.1, sd: 28.1 },
};
let profile = null;
let records = [];
try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(saved)) {
        records = saved.filter(
            (item) =>
                item && Number.isInteger(item.reaction) && item.reaction >= 0,
        );
    }
} catch {
    elements.storage.hidden = false;
}

function ms(value) {
    return value.toLocaleString('ko-KR') + ' ms';
}

function mean(values) {
    let sum = 0;
    for (const value of values) {
        sum += value;
    }
    return sum / values.length;
}

let phase = 'idle';
let beganAt = 0;
let signalAt = 0;
let delayTimer;
let signalFrame;
let clockFrame;

function ageGroupFor(years) {
    if (!Number.isInteger(years) || years < 18) return '';
    if (years <= 24) return '18–24';
    if (years <= 31) return '25–31';
    if (years <= 38) return '32–38';
    if (years <= 45) return '39–45';
    if (years <= 51) return '46–51';
    if (years <= 58) return '51–58';
    if (years <= 65) return '59–65';
    return '';
}

function display(next, title, subtitle) {
    phase = next;
    target.dataset.phase = next;
    prompt.textContent = title;
    hint.textContent = subtitle;
}

function updateClock() {
    const since = phase === 'ready' ? signalAt : beganAt;
    clock.textContent = ms(Math.max(0, Math.round(performance.now() - since)));
    clockFrame = requestAnimationFrame(updateClock);
}

function stopTimers() {
    clearTimeout(delayTimer);
    cancelAnimationFrame(signalFrame);
    cancelAnimationFrame(clockFrame);
}

function measuring() {
    return phase === 'waiting' || phase === 'ready';
}

function activate(event) {
    if (measuring()) respond(event);
    else begin();
}

function begin() {
    beganAt = performance.now();
    display('waiting', '기다리세요', '초록색이 되면 클릭 · 터치 · 스페이스바');
    elements['clock-label'].textContent = '대기 경과 시간';
    target.focus({ preventScroll: true });
    updateClock();
    delayTimer = setTimeout(
        () => {
            signalFrame = requestAnimationFrame(() => {
                display('ready', '지금!', '클릭 · 터치 · 스페이스바');
                signalAt = performance.now();
                elements['clock-label'].textContent = '반응 경과 시간';
                clock.textContent = '0 ms';
            });
        },
        1500 + Math.random() * 3500,
    );
}

function respond(event) {
    const now = performance.now();
    const inputAt =
        event.timeStamp >= beganAt && event.timeStamp <= now
            ? event.timeStamp
            : now;
    stopTimers();
    if (phase === 'waiting' || inputAt < signalAt) {
        clock.textContent = ms(Math.round(inputAt - beganAt));
        elements['clock-label'].textContent = '대기 경과 시간';
        display(
            'early',
            '부정 출발',
            '다시 눌러 시작하고 초록색이 되면 반응하세요',
        );
        return;
    }
    const reaction = Math.round(inputAt - signalAt);
    clock.textContent = ms(reaction);
    elements['clock-label'].textContent = '반응시간';
    display('result', ms(reaction), '다시 누르면 다음 측정을 시작합니다');
    records.push({
        nickname: profile.nickname,
        age: profile.age,
        reaction,
    });
    try {
        localStorage.setItem(storageKey, JSON.stringify(records));
        elements.storage.hidden = true;
    } catch {
        elements.storage.hidden = false;
    }
    renderRecords();
}

function normalCdf(z) {
    const x = Math.abs(z) / Math.sqrt(2);
    const t = 1 / (1 + 0.3275911 * x);
    const tail =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t -
            0.284496736) *
            t +
            0.254829592) *
        t *
        Math.exp(-x * x);
    return z < 0 ? tail / 2 : 1 - tail / 2;
}

function comparisonCells(reaction, { mean: groupMean, sd }) {
    const fasterShare = 100 * normalCdf((reaction - groupMean) / sd);
    let rank = fasterShare.toFixed(1) + '%';
    if (fasterShare < 0.1) rank = '0.1% 미만';
    if (fasterShare > 99.9) rank = '99.9% 초과';

    const difference = Math.round((reaction - groupMean) * 10) / 10;
    let gap = '평균과 같음';
    if (difference !== 0) {
        const direction = difference < 0 ? '빠름' : '느림';
        gap = Math.abs(difference).toFixed(1) + ' ms ' + direction;
    }
    return [rank, groupMean.toFixed(1) + ' ms', gap];
}

function renderRecords() {
    const currentRecords = records.filter(
        (record) =>
            record.nickname === profile.nickname &&
            Number(record.age) === profile.age,
    );
    elements.count.textContent =
        currentRecords.length.toLocaleString('ko-KR') + '회';
    if (currentRecords.length) {
        const reactionValues = currentRecords.map((record) => record.reaction);
        elements.best.textContent = ms(Math.min(...reactionValues));
        elements.average.textContent = ms(Math.round(mean(reactionValues)));
    } else {
        elements.best.textContent = '—';
        elements.average.textContent = '—';
    }

    elements['record-list'].replaceChildren();
    const rows = currentRecords.slice().reverse();
    if (!rows.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 7;
        cell.className = 'empty-row';
        cell.textContent = '아직 기록이 없습니다.';
        row.append(cell);
        elements['record-list'].append(row);
    } else {
        rows.forEach((record) => {
            const comparison = comparisonCells(
                record.reaction,
                ageStats[profile.ageGroup],
            );
            const row = document.createElement('tr');
            [
                record.nickname,
                record.age + '세',
                profile.ageGroup,
                ms(record.reaction),
                ...comparison,
            ].forEach((value) => {
                const cell = document.createElement('td');
                cell.textContent = value;
                row.append(cell);
            });
            elements['record-list'].append(row);
        });
    }
    updateCandidate(currentRecords);
    const recent = currentRecords.slice(-10);
    elements.trend.hidden = !recent.length;
    const maximum = Math.max(1, ...recent.map((record) => record.reaction));
    elements.bars.replaceChildren();
    recent.forEach((record, index) => {
        const bar = document.createElement('li');
        const height = (record.reaction / maximum) * 100;
        bar.style.setProperty('--height', height + '%');
        bar.textContent = record.reaction;
        bar.setAttribute(
            'aria-label',
            index + 1 + '번째 ' + ms(record.reaction),
        );
        elements.bars.append(bar);
    });
    elements.bars.scrollLeft = elements.bars.scrollWidth;
}

const nicknameStatus = elements['nickname-status'];
const startButton = profileForm.querySelector('button');
const duplicateMessage =
    '이미 등록된 닉네임입니다. 다른 닉네임을 입력해 주세요.';

profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (startButton.disabled) return;
    const cleanNickname = nickname.value.trim();
    const years = Number(age.value);
    const ageGroup = ageGroupFor(years);
    if (!cleanNickname) {
        nickname.setCustomValidity('공백 이외의 문자를 입력하세요.');
        nickname.reportValidity();
        return;
    }
    if (!ageGroup) {
        age.setCustomValidity('18세부터 65세 사이의 나이를 입력하세요.');
        age.reportValidity();
        return;
    }
    age.setCustomValidity('');
    startButton.disabled = nickname.readOnly = age.readOnly = true;
    nicknameStatus.hidden = false;
    nicknameStatus.textContent = '닉네임 중복 확인 중…';
    try {
        const db = await database();
        const { data, error } = await db.rpc('reaction_nickname_taken', {
            n: cleanNickname,
        });
        if (error) throw error;
        if (typeof data !== 'boolean')
            throw new Error('Invalid nickname response');
        if (data) {
            nicknameStatus.textContent = duplicateMessage;
            nickname.focus();
            nickname.select();
            return;
        }
        nicknameStatus.hidden = true;
    } catch {
        nicknameStatus.textContent =
            '닉네임을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.';
        return;
    } finally {
        startButton.disabled = nickname.readOnly = age.readOnly = false;
    }
    profile = { nickname: cleanNickname, age: years, ageGroup };
    elements['profile-info'].textContent =
        cleanNickname + ' · ' + years + '세 · ' + ageGroup;
    welcome.hidden = true;
    testApp.hidden = false;
    display('idle', '테스트 준비', '이곳을 누르거나 스페이스바로 시작하세요');
    clock.textContent = '0 ms';
    elements['clock-label'].textContent = '경과 시간';
    document.querySelector('.record-panel').open = true;
    target.focus();
    renderRecords();
    loadBoard();
});

elements['change-profile'].addEventListener('click', () => {
    stopTimers();
    testApp.hidden = true;
    welcome.hidden = false;
    profile = null;
    nickname.value = '';
    age.value = '';
    nickname.focus();
});

nickname.addEventListener('input', () => {
    nickname.setCustomValidity('');
    nicknameStatus.hidden = true;
});
document.addEventListener('keydown', (event) => {
    if (!profile || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code !== 'Space' && event.key !== 'Enter') return;
    if (![target, document.body].includes(event.target)) return;
    event.preventDefault();
    if (event.repeat) return;
    activate(event);
});

age.addEventListener('input', () => age.setCustomValidity(''));
target.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    activate(event);
});
target.addEventListener('click', (event) => {
    if (event.detail !== 0) return;
    activate(event);
});
document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !measuring()) return;
    stopTimers();
    clock.textContent = '0 ms';
    elements['clock-label'].textContent = '경과 시간';
    display('idle', '측정 취소', '페이지가 숨겨져 측정을 중단했습니다');
});

let clientPromise;
let submission;
let busy = false;
let requestId = 0;

function database() {
    if (!clientPromise) {
        clientPromise =
            import('https://esm.sh/@supabase/supabase-js@2.49.4?bundle')
                .then(({ createClient }) =>
                    createClient(
                        'https://wwpfjhherxorrcrrxwwh.supabase.co',
                        'sb_publishable_sXfRuI7VA8DMDv4vIQ8WEA_dDHOUVLr',
                        { auth: { detectSessionInUrl: false } },
                    ),
                )
                .catch((error) => {
                    clientPromise = null;
                    throw error;
                });
    }
    return clientPromise;
}

function rankingStats(average, best) {
    const bestTime = best == null ? '—' : ms(best);
    return '5회 평균 ' + average.toFixed(1) + ' ms · 최고 기록 ' + bestTime;
}

function updateCandidate(rows) {
    const times = rows.slice(-5).map((row) => row.reaction);
    submission = null;
    if (times.length < 5) {
        elements.candidate.textContent =
            '등록까지 ' + (5 - times.length) + '회 남았습니다.';
    } else if (times.some((time) => time < 100 || time > 5000)) {
        elements.candidate.textContent =
            '최근 5회가 모두 100~5,000 ms일 때 등록할 수 있습니다.';
    } else {
        submission = { n: profile.nickname, b: profile.ageGroup, times };
        elements.candidate.textContent =
            '최근 ' + rankingStats(mean(times), Math.min(...times));
    }
    elements.publish.disabled = busy || !submission;
}

const rankTabs = [elements.avgTab, elements.bestTab];
rankTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
        if (tab.tabIndex === 0) return;
        for (const button of rankTabs) {
            button.tabIndex = button === tab ? 0 : -1;
            button.setAttribute('aria-selected', String(button === tab));
        }
        elements.rankPanel.setAttribute('aria-labelledby', tab.id);
        loadBoard();
    });
    tab.addEventListener('keydown', (event) => {
        let next;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = 1;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            next = index === 0 ? 1 : 0;
        } else return;
        event.preventDefault();
        rankTabs[next].focus();
        rankTabs[next].click();
    });
});

async function fetchRanking(db, nickname, best) {
    const args = { b: null, n: nickname };
    if (best) {
        const result = await db.rpc('reaction_board', {
            ...args,
            by_best: true,
        });
        if (!result.error) return result.data;
        if (result.error.code !== 'PGRST202') throw result.error;
    }
    const { data, error } = await db.rpc('reaction_board', args);
    if (error) throw error;
    if (!best) return data;
    // 전체 기록을 받은 경우에만 브라우저에서 최고 기록 순위를 계산한다.
    if (data.total !== data.leaders.length)
        throw new Error('전체 기록 조회 실패');
    const leaders = data.leaders
        .filter((row) => row.best_ms != null)
        .sort(
            (a, b) =>
                a.best_ms - b.best_ms || a.nickname.localeCompare(b.nickname),
        );
    let rank = 1;
    for (let i = 0; i < leaders.length; i++) {
        if (i > 0 && leaders[i].best_ms !== leaders[i - 1].best_ms) {
            rank = i + 1;
        }
        leaders[i].pos = rank;
    }
    return {
        ...data,
        leaders,
        total: leaders.length,
        personal: leaders.find((row) => row.mine),
    };
}

async function loadBoard(message = '') {
    const id = ++requestId;
    const current = profile;
    elements.leaders.replaceChildren();
    elements.boardStatus.textContent = '순위를 불러오는 중…';
    try {
        const db = await database();
        const data = await fetchRanking(
            db,
            current.nickname,
            elements.bestTab.tabIndex === 0,
        );
        if (id !== requestId || current !== profile) return;
        const me = data.personal;
        let summary = data.total
            ? '참여자 ' + data.total + '명'
            : '아직 등록된 기록이 없습니다.';
        if (me) {
            const percent = (100 * me.pos) / data.total;
            summary +=
                ' · 내 기록 ' +
                me.nickname +
                ' · ' +
                rankingStats(me.score, me.best_ms) +
                ' · ' +
                me.pos +
                '위 · 상위 ' +
                (percent < 0.1 ? '0.1% 미만' : percent.toFixed(1) + '%');
        }
        elements.boardStatus.textContent = message + summary;
        for (const item of data.leaders) {
            const row = document.createElement('tr');
            if (item.mine) row.className = 'mine';
            for (const value of [
                item.pos,
                item.nickname,
                item.band,
                ms(item.score.toFixed(1)),
                item.best_ms == null ? '—' : ms(item.best_ms),
            ]) {
                const cell = document.createElement('td');
                cell.textContent = value;
                row.append(cell);
            }
            elements.leaders.append(row);
        }
    } catch {
        if (id === requestId && current === profile) {
            elements.boardStatus.textContent =
                message +
                '순위를 불러오지 못했습니다. 새로고침으로 다시 시도하세요.';
        }
    }
}

elements.publish.addEventListener('click', async () => {
    if (busy || !submission) return;
    const values = submission;
    const current = profile;
    busy = true;
    ++requestId;
    elements.publish.disabled = true;
    elements.boardStatus.textContent = '등록 중…';
    try {
        const db = await database();
        const session = await db.auth.getSession();
        if (session.error) throw session.error;
        if (!session.data.session) {
            const login = await db.auth.signInAnonymously();
            if (login.error) throw login.error;
        }
        const { error } = await db.rpc('reaction_submit', values);
        if (error) throw error;
        if (profile === current)
            await loadBoard(
                '등록 처리 완료 · 5회 평균과 최고 기록은 각각 더 빠른 값이 유지됩니다. ',
            );
    } catch (error) {
        if (profile !== current) return;
        if (error.code === '23505') {
            elements.boardStatus.textContent = duplicateMessage;
        } else {
            elements.boardStatus.textContent =
                '등록 실패 · 개인 기록은 유지됩니다.';
        }
    } finally {
        busy = false;
        elements.publish.disabled = !submission;
    }
});
elements.refresh.addEventListener('click', () => loadBoard());
