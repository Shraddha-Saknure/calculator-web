const inputbox = document.getElementById('inputbox');
const buttons = Array.from(document.querySelectorAll('.btn'));
const themeToggle = document.getElementById('theme-toggle');
const historyEl = document.getElementById('history');

// Initialize theme from localStorage
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const checkbox = document.getElementById('theme-toggle');
    checkbox.checked = theme === 'light';
    localStorage.setItem('calc-theme', theme);
}

const savedTheme = localStorage.getItem('calc-theme') || 'dark';
applyTheme(savedTheme);

themeToggle.addEventListener('change', (e) => {
    applyTheme(e.target.checked ? 'light' : 'dark');
});

// ----- Shunting-yard (infix -> RPN) and RPN evaluator -----
const OPERATORS = {
    '+': { prec: 2, assoc: 'L' },
    '-': { prec: 2, assoc: 'L' },
    '*': { prec: 3, assoc: 'L' },
    '/': { prec: 3, assoc: 'L' }
};

function isNumber(token) {
    return /^\d+(\.\d+)?$/.test(token) || /^\.\d+$/.test(token);
}

function tokenize(expr) {
    // Replace Unicode operators with normal ones, trim
    expr = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
        const ch = expr[i];
        if (ch === ' ') { i++; continue; }

        // number (including leading . like .5)
        if ((ch >= '0' && ch <= '9') || ch === '.') {
            let j = i + 1;
            while (j < expr.length && ((expr[j] >= '0' && expr[j] <= '9') || expr[j] === '.')) j++;
            tokens.push(expr.slice(i, j));
            i = j;
            continue;
        }

        // handle unary minus: if '-' at start or after '(', or another operator
        if (ch === '-') {
            const prev = tokens.length ? tokens[tokens.length - 1] : null;
            if (!prev || prev === '(' || prev in OPERATORS) {
                // treat unary minus as 0 and binary - operator: push 0 then '-'
                tokens.push('0');
            }
            tokens.push('-');
            i++; continue;
        }

        // single-char operators and parentheses
        tokens.push(ch);
        i++;
    }
    return tokens;
}

function toRPN(tokens) {
    const out = [];
    const ops = [];
    tokens.forEach(token => {
        if (isNumber(token)) {
            out.push(token);
        } else if (token in OPERATORS) {
            while (ops.length) {
                const top = ops[ops.length - 1];
                if (top in OPERATORS && ((OPERATORS[token].assoc === 'L' && OPERATORS[token].prec <= OPERATORS[top].prec) || (OPERATORS[token].assoc === 'R' && OPERATORS[token].prec < OPERATORS[top].prec))) {
                    out.push(ops.pop());
                } else break;
            }
            ops.push(token);
        } else if (token === '(') {
            ops.push(token);
        } else if (token === ')') {
            while (ops.length && ops[ops.length - 1] !== '(') {
                out.push(ops.pop());
            }
            if (ops.length && ops[ops.length - 1] === '(') ops.pop();
            else throw new Error('Mismatched parentheses');
        } else {
            throw new Error('Unknown token ' + token);
        }
    });
    while (ops.length) {
        const t = ops.pop();
        if (t === '(' || t === ')') throw new Error('Mismatched parentheses');
        out.push(t);
    }
    return out;
}

function evalRPN(rpn) {
    const stack = [];
    rpn.forEach(tok => {
        if (isNumber(tok)) stack.push(parseFloat(tok));
        else {
            const b = stack.pop();
            const a = stack.pop();
            if (a === undefined || b === undefined) throw new Error('Invalid expression');
            switch (tok) {
                case '+': stack.push(a + b); break;
                case '-': stack.push(a - b); break;
                case '*': stack.push(a * b); break;
                case '/': if (b === 0) throw new Error('Division by zero'); stack.push(a / b); break;
                default: throw new Error('Unknown operator ' + tok);
            }
        }
    });
    if (stack.length !== 1) throw new Error('Invalid expression');
    return stack[0];
}

function calculateExpression(expr) {
    const tokens = tokenize(expr);
    const rpn = toRPN(tokens);
    return evalRPN(rpn);
}

// Append to history list (keep up to 10 entries)
function addHistory(entry) {
    const listId = 'calc-history-list';
    let list = document.getElementById(listId);
    if (!list) {
        list = document.createElement('ul');
        list.id = listId;
        historyEl.innerHTML = '';
        historyEl.appendChild(list);
    }
    const li = document.createElement('li');
    li.textContent = entry;
    list.insertBefore(li, list.firstChild);
    while (list.children.length > 10) list.removeChild(list.lastChild);
}

// Clear history UI and localStorage (if used in future)
const clearHistoryBtn = document.getElementById('clear-history');
if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', () => {
        const list = document.getElementById('calc-history-list');
        if (list) list.remove();
        historyEl.textContent = '';
        try { localStorage.removeItem('calc-full-history'); } catch {}
    });
}

buttons.forEach(btn => {
    btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-value');
        const action = btn.getAttribute('data-action');

        if (action === 'clear') { inputbox.value = ''; return; }
        if (action === 'del') { inputbox.value = inputbox.value.slice(0, -1); return; }
        if (action === 'equals') {
            try {
                const expr = inputbox.value;
                const result = calculateExpression(expr || '0');
                addHistory(`${expr} = ${result}`);
                inputbox.value = String(result);
            } catch (err) {
                inputbox.value = 'Error';
                historyEl.textContent = err.message;
            }
            return;
        }

        if (val) {
            // append and normalize operators (use standard ascii ops for parsing)
            const norm = val.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
            inputbox.value += norm;
        }
    });
});

// keyboard support
document.addEventListener('keydown', (e) => {
    const allowed = '0123456789+-*/().';
    if (allowed.includes(e.key)) {
        inputbox.value += e.key;
    } else if (e.key === 'Enter') {
        try {
            const result = calculateExpression(inputbox.value || '0');
            addHistory(`${inputbox.value} = ${result}`);
            inputbox.value = String(result);
        } catch { inputbox.value = 'Error'; }
    } else if (e.key === 'Backspace') {
        inputbox.value = inputbox.value.slice(0, -1);
    } else if (e.key.toLowerCase() === 'c' && (e.ctrlKey || e.metaKey)) {
        inputbox.value = '';
    }
});