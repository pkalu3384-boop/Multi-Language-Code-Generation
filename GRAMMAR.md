# Controlled English grammar

Write one instruction per line or separate sentences with periods. Short clauses may be joined by “and” followed by a command. Use double quotes for literal messages. Identifiers are case-insensitive and normalized to lower case. A phrase must match a supported pattern. The translator never guesses missing variables.

## Core syntax

The notation below describes canonical forms. Quoted words are terminals. Square brackets indicate optional syntax and braces indicate repetition. The parser also normalizes common aliases such as “show” and “display” to output, and “compute” and “find” to calculations.

```ebnf
program     = { function }, statement, { statement } ;
statement   = read | assign | print | classify | conditional | loop | array | update ;
read        = "read", names | "ask the user for", quantity ;
quantity    = "a number" | "two numbers" | "three numbers" ;
names       = name | name, "and", name | name, ",", name, "and", name ;
assign      = "declare", name | "let", name, "be", value
            | "set", name, "to", value | name, "=", expression ;
print       = "print", (value | quoted_text | array_name)
            | "print numbers from", expression, "to", expression ;
value       = expression | aggregate | "factorial of", expression
            | "sum of numbers from", expression, "to", expression
            | "length of", array_name ;
aggregate   = ("sum" | "product" | "difference" | "quotient" | "largest" | "smallest"),
              "of", (names | quantity | array_name) ;
classify    = "check if", expression, "is", ("even or odd" | "positive or negative") ;
conditional = "if", test, "then", block, { "else if", test, "then", block },
              [ "else", block ], "end if" ;
loop        = "for", name, "from", expression, "to", expression, block, "end for"
            | "for each", name, "in", array_name, block, "end for"
            | "while", test, block, "end while" ;
block       = statement, { statement } ;
array       = "create array", name, "with", "[", expression, { ",", expression }, "]" ;
update      = "add", expression, "to", name | "subtract", expression, "from", name
            | ("multiply" | "divide"), name, "by", expression
            | ("increment" | "decrement"), name, [ "by", expression ] ;
function    = "define function", name, "(", name, { ",", name }, ")",
              "that returns", expression ;
test        = expression, comparison, expression
            | expression, "is", ("even" | "odd" | "positive" | "negative" | "zero") ;
comparison  = "==" | "!=" | "<" | ">" | "<=" | ">=" ;
expression  = term, { ("+" | "-"), term } ;
term        = factor, { ("*" | "/" | "%"), factor } ;
factor      = integer | name | "-", factor | "(", expression, ")"
            | array_name, "[", unsigned_integer, "]"
            | name, "(", expression, { ",", expression }, ")" ;
```

## Semantic rules

- Use names beginning with an English letter followed by letters, digits or underscores, up to 30 characters. Avoid language keywords, compiler helper names and grammar words. A plain declaration initializes a variable to zero. Set creates or updates an integer.
- Anonymous inputs use n for one number and a, b, c for two or three. “Their sum” refers to a recent unambiguous input group. Refer to explicit names for more complex algorithms. “It” can refer to the last assignment or a single input. “The result” can refer to a calculated value.
- A standalone request such as “find the largest of three numbers” supplies the needed reads. The last calculation may directly produce output. For calculations in a longer sequence, name the result with set or explicitly print it.
- Write a single condition per if or while. Nest tests for additional conditions. A short block can occupy a single sentence, such as `If x > 0 then print x else print 0.` Close multiline blocks explicitly. Variables created in a branch or loop are local to that block. To preserve a total, initialize it before the loop.
- Ranges count upward by one and include both ends. Bounds are evaluated when entering the loop. An empty range executes zero times. Use while and decrement for countdowns. The compiler checks the syntax of while loops without trying to prove termination.
- Valid numeric inputs are whole numbers. Keep values, intermediate operations and results within the signed 64-bit range. Integer division truncates toward zero. Remainder has the dividend's sign. Literal integers have at most 15 digits. A literal zero divisor is rejected. Input-dependent division by zero is a runtime error.
- Arrays contain 1 to 64 integers. Indexes in the English language are fixed, zero-based integers. Use sum, product, smallest, largest, length, print or a for-each loop. Difference and quotient require two scalar operands. Arrays have no insertion, deletion or resizing.
- Define functions before other statements. Each takes 1 to 5 parameters and returns one integer expression. Earlier functions may be called, including from a later function. Recursion and external libraries are unsupported.
- Factorial accepts 0 to 20. Positive-or-negative classification treats zero separately. For largest and smallest, equal values return the common value.
- Limit programs to 4,000 characters, 800 tokens, 12 nested blocks and 90 tokens in each arithmetic expression. Split long calculations into named intermediate values.

## Example trace

For `Ask the user for two numbers and print their sum.`, the parser recognizes an input clause and an output clause. The IR contains two declarations, two reads and a print operation with a binary addition as its value. The analysis screen displays evaluation of that expression separately from the print step. Each backend renders the same operation tree using its own types, syntax and I/O.

## Useful negative demonstrations

| Input | What the compiler should report |
| --- | --- |
| Print x. | x has no assigned value |
| Read a and b. Print it. | The reference is ambiguous |
| Print 3 / 0. | Invalid constant divisor |
| Set marks to [9, 7]. Print marks[2]. | Index outside the declared array |
| Sort these numbers using quicksort. | Unsupported instruction |
| Print 3.14. | Decimal literal outside the integer grammar |
